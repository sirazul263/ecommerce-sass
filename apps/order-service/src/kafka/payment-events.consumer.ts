import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { KafkaTopic, PaymentFailedEvent, PaymentSuccessEvent } from '@ecommerce/shared-types';
import { KafkaService } from './kafka.service';
import { OrdersService } from '../orders/orders.service';

@Injectable()
export class PaymentEventsConsumer implements OnModuleInit {
  private readonly logger = new Logger(PaymentEventsConsumer.name);

  constructor(
    private readonly kafka: KafkaService,
    private readonly ordersService: OrdersService,
  ) {}

  async onModuleInit(): Promise<void> {
    const consumer = await this.kafka.createConsumer(
      process.env.KAFKA_GROUP_ID_ORDER ?? 'order-service-group',
    );

    await consumer.subscribe({
      topics: [KafkaTopic.PAYMENT_SUCCESS, KafkaTopic.PAYMENT_FAILED],
      fromBeginning: false,
    });

    await consumer.run({
      eachMessage: async ({ topic, message }) => {
        try {
          if (topic === KafkaTopic.PAYMENT_SUCCESS) {
            const event = this.kafka.parseMessage<PaymentSuccessEvent>(message.value);
            if (event) {
              this.logger.log(`Payment success for order: ${event.orderId}`);
              await this.ordersService.updateStatusFromPayment(
                event.orderId,
                'PROCESSING',
                event.paymentId,
                'SUCCESS',
              );
            }
          } else if (topic === KafkaTopic.PAYMENT_FAILED) {
            const event = this.kafka.parseMessage<PaymentFailedEvent>(message.value);
            if (event) {
              this.logger.warn(`Payment failed for order: ${event.orderId} — ${event.reason}`);
              await this.ordersService.updateStatusFromPayment(
                event.orderId,
                'CANCELLED',
                event.paymentId,
                'FAILED',
              );
            }
          }
        } catch (error) {
          this.logger.error(`Error processing payment event on topic ${topic}`, error);
        }
      },
    });

    this.logger.log('Payment events consumer started [order-service]');
  }
}
