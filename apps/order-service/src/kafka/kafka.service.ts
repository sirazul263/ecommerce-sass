import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';

export interface KafkaMessage<T = unknown> {
  eventId: string;
  timestamp: string;
  version: string;
  data: T;
}

@Injectable()
export class KafkaService implements OnModuleInit {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Consumer[] = [];

  constructor(private readonly config: ConfigService) {
    const brokers = this.config.getOrThrow<string>('KAFKA_BROKERS').split(',');
    this.kafka = new Kafka({
      clientId: 'order-service',
      brokers,
      retry: { retries: 8, initialRetryTime: 300 },
    });
    this.producer = this.kafka.producer({ allowAutoTopicCreation: true });
  }

  async onModuleInit(): Promise<void> {
    await this.producer.connect();
    this.logger.log('Kafka producer connected [order-service]');
  }

  async publish<T>(topic: string, data: T): Promise<void> {
    const message: KafkaMessage<T> = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      data,
    };
    await this.producer.send({
      topic,
      messages: [
        {
          key: (data as Record<string, string>)['orderId'] ?? uuidv4(),
          value: JSON.stringify(message),
        },
      ],
    });
    this.logger.log(`Published [${topic}]: ${message.eventId}`);
  }

  async createConsumer(groupId: string): Promise<Consumer> {
    const consumer = this.kafka.consumer({
      groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
    await consumer.connect();
    this.consumers.push(consumer);
    return consumer;
  }

  parseMessage<T>(value: Buffer | string | null): T | null {
    if (!value) return null;
    try {
      const msg = JSON.parse(value.toString()) as KafkaMessage<T>;
      return msg.data;
    } catch {
      this.logger.error('Failed to parse Kafka message');
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
    for (const consumer of this.consumers) {
      await consumer.disconnect();
    }
  }
}
