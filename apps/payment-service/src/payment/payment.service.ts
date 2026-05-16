import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import {
  KafkaTopic,
  OrderConfirmedEvent,
  PaymentFailedEvent,
  PaymentSuccessEvent,
  PaymentProvider,
  PaymentStatus,
  EmailTemplate,
  NotificationEmailEvent,
} from '@ecommerce/shared-types';
import { v4 as uuidv4 } from 'uuid';
import { Prisma } from '@prisma/client';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly stripe: Stripe;

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
    private readonly config: ConfigService,
  ) {
    this.stripe = new Stripe(
      this.config.getOrThrow<string>('STRIPE_SECRET_KEY'),
      { apiVersion: '2024-12-18.acacia' },
    );
  }

  async processOrderConfirmed(event: OrderConfirmedEvent): Promise<void> {
    this.logger.log(`Processing payment for order: ${event.orderId}`);

    // Idempotency: check if payment already exists for this order
    const existing = await this.prisma.payment.findFirst({
      where: {
        orderId: event.orderId,
        status: { in: ['SUCCESS', 'PROCESSING'] },
      },
    });

    if (existing) {
      this.logger.warn(`Payment already exists for order ${event.orderId}, skipping`);
      return;
    }

    // Create pending payment record
    const payment = await this.prisma.payment.create({
      data: {
        orderId: event.orderId,
        userId: event.userId,
        amount: new Prisma.Decimal(event.total),
        currency: event.currency.toLowerCase(),
        status: 'PROCESSING',
        provider: 'STRIPE',
      },
    });

    try {
      // Create Stripe PaymentIntent
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: Math.round(event.total * 100), // Stripe uses cents
        currency: event.currency.toLowerCase(),
        metadata: {
          orderId: event.orderId,
          userId: event.userId,
          paymentId: payment.id,
        },
        idempotency_key: `order_${event.orderId}`,
      });

      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          providerPaymentIntentId: paymentIntent.id,
          status: 'PROCESSING',
          processedAt: new Date(),
        },
      });

      this.logger.log(
        `Stripe PaymentIntent created: ${paymentIntent.id} for order ${event.orderId}`,
      );

      // In a real flow, the client would confirm the payment using the client_secret.
      // For auto-payment methods (saved cards, etc.) the intent can be confirmed server-side.
      // We emit a pending event here; webhook will confirm success/failure.

    } catch (error) {
      const stripeError = error as Stripe.errors.StripeError;
      this.logger.error(`Stripe error for order ${event.orderId}: ${stripeError.message}`);

      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'FAILED',
          failureCode: stripeError.code ?? 'UNKNOWN',
          failureMessage: stripeError.message,
        },
      });

      await this.emitPaymentFailed(payment.id, event, stripeError.message, stripeError.code ?? 'STRIPE_ERROR');
    }
  }

  async handleStripeWebhook(
    rawBody: Buffer,
    signature: string,
  ): Promise<void> {
    const webhookSecret = this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET');
    let stripeEvent: Stripe.Event;

    try {
      stripeEvent = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (err) {
      throw new BadRequestException(`Webhook signature verification failed: ${(err as Error).message}`);
    }

    // Idempotent webhook processing
    const existingEvent = await this.prisma.webhookEvent.findUnique({
      where: { providerEventId: stripeEvent.id },
    });

    if (existingEvent?.processed) {
      this.logger.log(`Webhook ${stripeEvent.id} already processed`);
      return;
    }

    const webhookRecord = await this.prisma.webhookEvent.upsert({
      where: { providerEventId: stripeEvent.id },
      create: {
        provider: 'STRIPE',
        eventType: stripeEvent.type,
        providerEventId: stripeEvent.id,
        payload: stripeEvent as unknown as Prisma.JsonObject,
      },
      update: {},
    });

    try {
      switch (stripeEvent.type) {
        case 'payment_intent.succeeded':
          await this.handlePaymentIntentSucceeded(
            stripeEvent.data.object as Stripe.PaymentIntent,
          );
          break;
        case 'payment_intent.payment_failed':
          await this.handlePaymentIntentFailed(
            stripeEvent.data.object as Stripe.PaymentIntent,
          );
          break;
        default:
          this.logger.log(`Unhandled Stripe event: ${stripeEvent.type}`);
      }

      await this.prisma.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: { processed: true, processedAt: new Date() },
      });
    } catch (error) {
      await this.prisma.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: { error: (error as Error).message },
      });
      throw error;
    }
  }

  private async handlePaymentIntentSucceeded(
    intent: Stripe.PaymentIntent,
  ): Promise<void> {
    const orderId = intent.metadata['orderId'];
    const paymentId = intent.metadata['paymentId'];
    const userId = intent.metadata['userId'];

    if (!orderId || !paymentId) {
      this.logger.error('Missing orderId or paymentId in PaymentIntent metadata');
      return;
    }

    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'SUCCESS',
        providerPaymentId: intent.id,
        providerChargeId: typeof intent.latest_charge === 'string'
          ? intent.latest_charge
          : intent.latest_charge?.id,
        processedAt: new Date(),
      },
    });

    const successEvent: PaymentSuccessEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      paymentId: payment.id,
      orderId,
      userId: userId ?? payment.userId,
      userEmail: intent.metadata['userEmail'] ?? '',
      amount: intent.amount_received / 100,
      currency: intent.currency.toUpperCase(),
      provider: PaymentProvider.STRIPE,
      providerPaymentId: intent.id,
      providerPaymentIntentId: intent.id,
      status: PaymentStatus.SUCCESS,
      paidAt: new Date().toISOString(),
    };

    await this.kafka.publish(KafkaTopic.PAYMENT_SUCCESS, successEvent);

    // Send confirmation email via notification service
    const emailEvent: NotificationEmailEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      to: intent.metadata['userEmail'] ?? '',
      subject: `Payment Confirmed — Order #${orderId}`,
      template: EmailTemplate.PAYMENT_SUCCESS,
      data: {
        orderId,
        amount: intent.amount_received / 100,
        currency: intent.currency.toUpperCase(),
      },
    };
    await this.kafka.publish(KafkaTopic.NOTIFICATION_EMAIL, emailEvent);

    this.logger.log(`Payment SUCCESS: ${payment.id} for order ${orderId}`);
  }

  private async handlePaymentIntentFailed(
    intent: Stripe.PaymentIntent,
  ): Promise<void> {
    const orderId = intent.metadata['orderId'];
    const paymentId = intent.metadata['paymentId'];

    if (!orderId || !paymentId) return;

    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'FAILED',
        failureCode: intent.last_payment_error?.code ?? 'UNKNOWN',
        failureMessage: intent.last_payment_error?.message ?? 'Payment failed',
      },
    });

    const failedEvent: PaymentFailedEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      paymentId: payment.id,
      orderId,
      userId: payment.userId,
      amount: Number(payment.amount),
      currency: payment.currency.toUpperCase(),
      provider: PaymentProvider.STRIPE,
      reason: intent.last_payment_error?.message ?? 'Payment failed',
      errorCode: intent.last_payment_error?.code ?? 'UNKNOWN',
      failedAt: new Date().toISOString(),
    };

    await this.kafka.publish(KafkaTopic.PAYMENT_FAILED, failedEvent);
    this.logger.warn(`Payment FAILED: ${payment.id} for order ${orderId}`);
  }

  private async emitPaymentFailed(
    paymentId: string,
    event: OrderConfirmedEvent,
    reason: string,
    errorCode: string,
  ): Promise<void> {
    const failedEvent: PaymentFailedEvent = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      paymentId,
      orderId: event.orderId,
      userId: event.userId,
      amount: event.total,
      currency: event.currency,
      provider: PaymentProvider.STRIPE,
      reason,
      errorCode,
      failedAt: new Date().toISOString(),
    };
    await this.kafka.publish(KafkaTopic.PAYMENT_FAILED, failedEvent);
  }

  async getPaymentByOrder(orderId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });
    if (!payment) throw new NotFoundException(`No payment found for order ${orderId}`);
    return payment;
  }

  async createPaymentIntent(
    orderId: string,
    userId: string,
    userEmail: string,
    amount: number,
    currency = 'usd',
  ) {
    const intent = await this.stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: currency.toLowerCase(),
      metadata: { orderId, userId, userEmail },
      automatic_payment_methods: { enabled: true },
    });

    return {
      clientSecret: intent.client_secret,
      paymentIntentId: intent.id,
    };
  }
}
