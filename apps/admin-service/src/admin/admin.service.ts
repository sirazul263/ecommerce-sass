import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import {
  KafkaTopic,
  OrderConfirmedEvent,
  OrderCancelledEvent,
  EmailTemplate,
  NotificationEmailEvent,
} from '@ecommerce/shared-types';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
    private readonly http: HttpService,
  ) {}

  async confirmOrder(orderId: string, adminId: string): Promise<void> {
    const orderServiceUrl = process.env.ORDER_SERVICE_URL;

    // Fetch order details from order-service
    let order: {
      id: string;
      userId: string;
      userEmail: string;
      total: number;
      currency: string;
      status: string;
      shippingAddress: {
        fullName: string;
        street: string;
        city: string;
        state: string;
        country: string;
        zipCode: string;
      };
      items: Array<{
        productId: string;
        productName: string;
        productSku: string;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };

    try {
      const { data } = await firstValueFrom(
        this.http.get(`${orderServiceUrl}/api/v1/orders/${orderId}`),
      );
      order = data.data;
    } catch {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    if (order.status !== 'PENDING') {
      throw new BadRequestException(
        `Order ${orderId} cannot be confirmed (status: ${order.status})`,
      );
    }

    // Log admin action
    await this.prisma.adminLog.create({
      data: {
        adminId,
        action: 'ORDER_CONFIRMED',
        entityType: 'ORDER',
        entityId: orderId,
        details: { orderId, previousStatus: order.status },
      },
    });

    // Mark order as confirmed in order-service
    await firstValueFrom(
      this.http.post(`${orderServiceUrl}/api/v1/orders/internal/confirm`, {
        orderId,
      }),
    );

    // Publish order.confirmed event → triggers payment-service
    const confirmedEvent: OrderConfirmedEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      orderId: order.id,
      userId: order.userId,
      userEmail: order.userEmail,
      total: Number(order.total),
      currency: order.currency,
      shippingAddress: order.shippingAddress,
      items: order.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        productSku: i.productSku,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        subtotal: Number(i.subtotal),
      })),
    };

    await this.kafka.publish(KafkaTopic.ORDER_CONFIRMED, confirmedEvent);

    // Notify customer
    const emailEvent: NotificationEmailEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      to: order.userEmail,
      subject: `Your Order #${orderId} Has Been Confirmed`,
      template: EmailTemplate.ORDER_CONFIRMED,
      data: { orderId, total: Number(order.total) },
    };
    await this.kafka.publish(KafkaTopic.NOTIFICATION_EMAIL, emailEvent);

    this.logger.log(`Order ${orderId} confirmed by admin ${adminId}`);
  }

  async cancelOrder(orderId: string, adminId: string, reason: string): Promise<void> {
    const orderServiceUrl = process.env.ORDER_SERVICE_URL;

    await this.prisma.adminLog.create({
      data: {
        adminId,
        action: 'ORDER_CANCELLED',
        entityType: 'ORDER',
        entityId: orderId,
        details: { orderId, reason },
      },
    });

    // Emit cancellation event
    const cancelEvent: OrderCancelledEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      orderId,
      userId: '',
      reason,
      refundRequired: false,
    };

    await this.kafka.publish(KafkaTopic.ORDER_CANCELLED, cancelEvent);
    this.logger.log(`Order ${orderId} cancelled by admin ${adminId}`);
  }

  async getDashboardStats() {
    return this.prisma.adminLog.groupBy({
      by: ['action'],
      _count: { action: true },
    });
  }

  async getAdminLogs(page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      this.prisma.adminLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.adminLog.count(),
    ]);
    return { data: logs, meta: { total, page, limit } };
  }
}
