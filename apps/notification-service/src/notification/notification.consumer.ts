import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer } from 'kafkajs';
import {
  KafkaTopic,
  NotificationEmailEvent,
  PaymentSuccessEvent,
  PaymentFailedEvent,
  EmailTemplate,
} from '@ecommerce/shared-types';
import { EmailService } from '../email/email.service';
import { v4 as uuidv4 } from 'uuid';

interface KafkaMessageEnvelope<T> {
  eventId: string;
  timestamp: string;
  version: string;
  data: T;
}

@Injectable()
export class NotificationConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationConsumer.name);
  private kafka: Kafka;
  private consumer: Consumer;

  constructor(
    private readonly config: ConfigService,
    private readonly emailService: EmailService,
  ) {
    const brokers = this.config.getOrThrow<string>('KAFKA_BROKERS').split(',');
    this.kafka = new Kafka({
      clientId: 'notification-service',
      brokers,
      retry: { retries: 8, initialRetryTime: 300 },
    });
    this.consumer = this.kafka.consumer({
      groupId: this.config.get('KAFKA_GROUP_ID_NOTIFICATION', 'notification-service-group'),
      sessionTimeout: 30000,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.consumer.connect();

    await this.consumer.subscribe({
      topics: [
        KafkaTopic.NOTIFICATION_EMAIL,
        KafkaTopic.PAYMENT_SUCCESS,
        KafkaTopic.PAYMENT_FAILED,
      ],
      fromBeginning: false,
    });

    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        if (!message.value) return;

        try {
          const envelope = JSON.parse(
            message.value.toString(),
          ) as KafkaMessageEnvelope<unknown>;

          await this.dispatch(topic as KafkaTopic, envelope.data);
        } catch (error) {
          this.logger.error(`Error processing notification event on [${topic}]`, error);
        }
      },
    });

    this.logger.log('Notification consumer started');
  }

  private async dispatch(topic: KafkaTopic, data: unknown): Promise<void> {
    switch (topic) {
      case KafkaTopic.NOTIFICATION_EMAIL: {
        const event = data as NotificationEmailEvent;
        await this.emailService.send({
          to: event.to,
          subject: event.subject,
          template: event.template,
          data: event.data,
        });
        break;
      }

      case KafkaTopic.PAYMENT_SUCCESS: {
        const event = data as PaymentSuccessEvent;
        if (event.userEmail) {
          await this.emailService.send({
            to: event.userEmail,
            subject: `Payment Confirmed — Order #${event.orderId}`,
            template: EmailTemplate.PAYMENT_SUCCESS,
            data: {
              orderId: event.orderId,
              amount: event.amount,
              currency: event.currency,
            },
          });
        }
        break;
      }

      case KafkaTopic.PAYMENT_FAILED: {
        const event = data as PaymentFailedEvent;
        this.logger.warn(`Payment failed event for order ${event.orderId}`);
        // Could send email if we had userEmail in this event
        break;
      }

      default:
        this.logger.log(`Unhandled notification topic: ${topic}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.consumer.disconnect();
  }
}
