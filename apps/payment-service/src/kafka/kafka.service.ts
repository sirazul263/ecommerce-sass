import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Consumer, Kafka, Producer } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';

export interface KafkaMessage<T> {
  eventId: string;
  timestamp: string;
  version: string;
  data: T;
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Consumer[] = [];

  constructor(private readonly config: ConfigService) {
    const brokers = this.config.getOrThrow<string>('KAFKA_BROKERS').split(',');
    this.kafka = new Kafka({
      clientId: 'payment-service',
      brokers,
      retry: { retries: 8, initialRetryTime: 300 },
    });
    this.producer = this.kafka.producer({ allowAutoTopicCreation: true });
  }

  async onModuleInit(): Promise<void> {
    await this.producer.connect();
    this.logger.log('Kafka producer connected [payment-service]');
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
    for (const c of this.consumers) await c.disconnect();
  }

  async publish<T>(topic: string, data: T): Promise<void> {
    const msg: KafkaMessage<T> = {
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
          value: JSON.stringify(msg),
        },
      ],
    });
    this.logger.log(`Published [${topic}]: ${msg.eventId}`);
  }

  async createConsumer(groupId: string): Promise<Consumer> {
    const consumer = this.kafka.consumer({ groupId, sessionTimeout: 30000 });
    await consumer.connect();
    this.consumers.push(consumer);
    return consumer;
  }

  parseMessage<T>(value: Buffer | string | null): T | null {
    if (!value) return null;
    try {
      const parsed = JSON.parse(value.toString()) as KafkaMessage<T>;
      return parsed.data;
    } catch {
      return null;
    }
  }
}
