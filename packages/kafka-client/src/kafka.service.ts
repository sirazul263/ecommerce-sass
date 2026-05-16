import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  Consumer,
  ConsumerRunConfig,
  ConsumerSubscribeTopics,
  Kafka,
  KafkaConfig,
  Producer,
} from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';

export interface KafkaMessagePayload<T = unknown> {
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
  private consumers: Map<string, Consumer> = new Map();

  constructor(private readonly config: KafkaConfig & { groupId: string }) {}

  async onModuleInit(): Promise<void> {
    this.kafka = new Kafka({
      clientId: this.config.clientId,
      brokers: this.config.brokers,
      retry: {
        initialRetryTime: 300,
        retries: 8,
      },
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000,
    });

    await this.producer.connect();
    this.logger.log('Kafka producer connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
    for (const [groupId, consumer] of this.consumers) {
      await consumer.disconnect();
      this.logger.log(`Kafka consumer [${groupId}] disconnected`);
    }
  }

  async publish<T>(topic: string, payload: T): Promise<void> {
    const message: KafkaMessagePayload<T> = {
      eventId: uuidv4(),
      timestamp: new Date().toISOString(),
      version: '1.0',
      data: payload,
    };

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: (payload as Record<string, string>)['orderId'] ?? uuidv4(),
            value: JSON.stringify(message),
            headers: {
              eventId: message.eventId,
              timestamp: message.timestamp,
              version: message.version,
            },
          },
        ],
      });

      this.logger.log(`Published event to [${topic}]: ${message.eventId}`);
    } catch (error) {
      this.logger.error(`Failed to publish to [${topic}]`, error);
      throw error;
    }
  }

  async publishBatch<T>(
    messages: Array<{ topic: string; payload: T }>,
  ): Promise<void> {
    const topicMessages = messages.map(({ topic, payload }) => ({
      topic,
      messages: [
        {
          key: (payload as Record<string, string>)['orderId'] ?? uuidv4(),
          value: JSON.stringify({
            eventId: uuidv4(),
            timestamp: new Date().toISOString(),
            version: '1.0',
            data: payload,
          }),
        },
      ],
    }));

    await this.producer.sendBatch({ topicMessages });
  }

  async createConsumer(groupId: string): Promise<Consumer> {
    if (this.consumers.has(groupId)) {
      return this.consumers.get(groupId)!;
    }

    const consumer = this.kafka.consumer({
      groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
      maxWaitTimeInMs: 5000,
    });

    await consumer.connect();
    this.consumers.set(groupId, consumer);
    this.logger.log(`Kafka consumer created for group: ${groupId}`);
    return consumer;
  }

  async subscribe(
    groupId: string,
    topics: ConsumerSubscribeTopics,
    config: ConsumerRunConfig,
  ): Promise<void> {
    const consumer = await this.createConsumer(groupId);
    await consumer.subscribe(topics);
    await consumer.run(config);
    this.logger.log(
      `Consumer [${groupId}] subscribed to: ${JSON.stringify(topics.topics)}`,
    );
  }

  parseMessage<T>(value: Buffer | string | null): T | null {
    if (!value) return null;
    try {
      const parsed = JSON.parse(value.toString()) as KafkaMessagePayload<T>;
      return parsed.data;
    } catch {
      this.logger.error('Failed to parse Kafka message');
      return null;
    }
  }
}
