import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka;
  private producer: Producer;

  constructor(private readonly config: ConfigService) {
    const brokers = this.config.getOrThrow<string>('KAFKA_BROKERS').split(',');
    this.kafka = new Kafka({ clientId: 'admin-service', brokers });
    this.producer = this.kafka.producer({ allowAutoTopicCreation: true });
  }

  async onModuleInit(): Promise<void> {
    await this.producer.connect();
    this.logger.log('Kafka producer connected [admin-service]');
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
  }

  async publish<T>(topic: string, data: T): Promise<void> {
    await this.producer.send({
      topic,
      messages: [
        {
          key: (data as Record<string, string>)['orderId'] ?? uuidv4(),
          value: JSON.stringify({
            eventId: uuidv4(),
            timestamp: new Date().toISOString(),
            version: '1.0',
            data,
          }),
        },
      ],
    });
    this.logger.log(`Published to [${topic}]`);
  }
}
