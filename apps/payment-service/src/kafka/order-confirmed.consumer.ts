import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { KafkaTopic, OrderConfirmedEvent } from '@ecommerce/shared-types';
import { KafkaService } from './kafka.service';
import { PaymentService } from '../payment/payment.service';

@Injectable()
export class OrderConfirmedConsumer implements OnModuleInit {
  private readonly logger = new Logger(OrderConfirmedConsumer.name);

  constructor(
    private readonly kafka: KafkaService,
    private readonly paymentService: PaymentService,
  ) {}

  async onModuleInit(): Promise<void> {
    const groupId =
      process.env.KAFKA_GROUP_ID_PAYMENT ?? 'payment-service-group';
    const consumer = await this.kafka.createConsumer(groupId);

    await consumer.subscribe({
      topics: [KafkaTopic.ORDER_CONFIRMED],
      fromBeginning: false,
    });

    await consumer.run({
      eachMessage: async ({ topic: _topic, partition, message }) => {
        const event = this.kafka.parseMessage<OrderConfirmedEvent>(message.value);

        if (!event) {
          this.logger.warn(`Received null event on partition ${partition}`);
          return;
        }

        this.logger.log(
          `Consuming order.confirmed for order: ${event.orderId}`,
        );

        try {
          await this.paymentService.processOrderConfirmed(event);
        } catch (error) {
          this.logger.error(
            `Failed to process order.confirmed for ${event.orderId}`,
            error,
          );
          // In production: push to DLQ (dead-letter queue) or retry topic
        }
      },
    });

    this.logger.log(
      `OrderConfirmedConsumer started — group: ${groupId}`,
    );
  }
}
