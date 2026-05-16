import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  KafkaTopic,
  OrderCreatedEvent,
  OrderStatusUpdatedEvent,
  OrderStatus,
  EmailTemplate,
  NotificationEmailEvent,
} from '@ecommerce/shared-types';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
    private readonly http: HttpService,
  ) {}

  async create(
    userId: string,
    userEmail: string,
    dto: CreateOrderDto,
  ) {
    // Step 1: Validate products & stock via product-service
    const productServiceUrl = process.env.PRODUCT_SERVICE_URL;
    let products: Array<{
      id: string;
      name: string;
      sku: string;
      price: string;
      images: Array<{ url: string }>;
    }>;

    try {
      const { data } = await firstValueFrom(
        this.http.post(`${productServiceUrl}/api/v1/products/internal/validate-stock`, {
          items: dto.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
        }),
      );
      products = data.data;
    } catch (error) {
      this.logger.error('Stock validation failed', error);
      throw new BadRequestException('Unable to validate product stock');
    }

    // Step 2: Build order items with current prices
    const orderItems = dto.items.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) throw new NotFoundException(`Product ${item.productId} not found`);

      const unitPrice = new Prisma.Decimal(product.price);
      const subtotal = unitPrice.mul(item.quantity);

      return {
        productId: item.productId,
        productName: product.name,
        productSku: product.sku,
        productImage: product.images?.[0]?.url,
        quantity: item.quantity,
        unitPrice,
        subtotal,
      };
    });

    // Step 3: Calculate totals
    const subtotal = orderItems.reduce(
      (sum, i) => sum.add(i.subtotal),
      new Prisma.Decimal(0),
    );
    const taxRate = new Prisma.Decimal('0.1'); // 10% tax
    const tax = subtotal.mul(taxRate).toDecimalPlaces(2);
    const shippingCost = new Prisma.Decimal(dto.shippingCost ?? 0);
    const total = subtotal.add(tax).add(shippingCost);

    // Step 4: Create order in DB
    const order = await this.prisma.order.create({
      data: {
        userId,
        userEmail,
        subtotal,
        tax,
        shippingCost,
        total,
        currency: dto.currency ?? 'USD',
        shippingAddress: dto.shippingAddress as unknown as Prisma.JsonObject,
        notes: dto.notes,
        items: { create: orderItems },
      },
      include: { items: true },
    });

    // Step 5: Reserve stock
    try {
      await firstValueFrom(
        this.http.post(`${productServiceUrl}/api/v1/products/internal/reserve-stock`, {
          items: dto.items,
        }),
      );
    } catch {
      // Compensate: cancel the order if stock reservation fails
      await this.prisma.order.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' },
      });
      throw new BadRequestException('Failed to reserve stock. Order cancelled.');
    }

    // Step 6: Publish order.created Kafka event
    const event: OrderCreatedEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      orderId: order.id,
      userId,
      userEmail,
      items: order.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        productSku: i.productSku,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        subtotal: Number(i.subtotal),
      })),
      subtotal: Number(order.subtotal),
      tax: Number(order.tax),
      shippingCost: Number(order.shippingCost),
      total: Number(order.total),
      currency: order.currency,
      shippingAddress: dto.shippingAddress,
    };

    await this.kafka.publish(KafkaTopic.ORDER_CREATED, event);

    // Step 7: Notify customer
    const emailEvent: NotificationEmailEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      to: userEmail,
      subject: `Order Placed — #${order.id}`,
      template: EmailTemplate.ORDER_PLACED,
      data: { orderId: order.id, total: Number(order.total) },
    };
    await this.kafka.publish(KafkaTopic.NOTIFICATION_EMAIL, emailEvent);

    this.logger.log(`Order created: ${order.id} for user: ${userId}`);
    return order;
  }

  async findByUser(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where: { userId } }),
    ]);

    return {
      data: orders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    };
  }

  async findOne(id: string, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) throw new NotFoundException(`Order ${id} not found`);
    if (userId && order.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }
    return order;
  }

  async updateStatusFromPayment(
    orderId: string,
    status: 'PROCESSING' | 'CANCELLED',
    paymentId?: string,
    paymentStatus?: string,
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Order not found for status update: ${orderId}`);
      return;
    }

    const previousStatus = order.status as unknown as OrderStatus;

    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        ...(paymentId && { paymentId }),
        ...(paymentStatus && { paymentStatus }),
      },
    });

    const statusEvent: OrderStatusUpdatedEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      orderId,
      userId: order.userId,
      previousStatus,
      newStatus: status as unknown as OrderStatus,
    };

    await this.kafka.publish(KafkaTopic.ORDER_STATUS_UPDATED, statusEvent);
    this.logger.log(`Order ${orderId} status → ${status}`);
  }

  async cancelOrder(id: string, userId: string): Promise<void> {
    const order = await this.findOne(id, userId);

    if (!['PENDING', 'CONFIRMED'].includes(order.status)) {
      throw new BadRequestException('Cannot cancel order in current status');
    }

    await this.prisma.order.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    this.logger.log(`Order ${id} cancelled by user ${userId}`);
  }

  // Called by admin-service via event (order.confirmed)
  async markAsConfirmed(orderId: string): Promise<void> {
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });
    this.logger.log(`Order ${orderId} marked as CONFIRMED`);
  }

  // Admin: list all orders
  async findAll(page = 1, limit = 20, status?: string) {
    const skip = (page - 1) * limit;
    const where = status ? { status: status as 'PENDING' } : {};

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    };
  }
}
