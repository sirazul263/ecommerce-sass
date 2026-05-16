import { DynamicModule, Global, Module } from '@nestjs/common';
import { KafkaConfig } from 'kafkajs';
import { KafkaService } from './kafka.service';

export interface KafkaModuleOptions extends KafkaConfig {
  groupId: string;
}

@Global()
@Module({})
export class KafkaModule {
  static forRoot(options: KafkaModuleOptions): DynamicModule {
    return {
      module: KafkaModule,
      providers: [
        {
          provide: 'KAFKA_OPTIONS',
          useValue: options,
        },
        {
          provide: KafkaService,
          useFactory: () => {
            return new KafkaService(options);
          },
        },
      ],
      exports: [KafkaService],
    };
  }

  static forRootAsync(options: {
    useFactory: (...args: unknown[]) => KafkaModuleOptions | Promise<KafkaModuleOptions>;
    inject?: unknown[];
  }): DynamicModule {
    return {
      module: KafkaModule,
      providers: [
        {
          provide: KafkaService,
          useFactory: async (...args: unknown[]) => {
            const config = await options.useFactory(...args);
            return new KafkaService(config);
          },
          inject: options.inject ?? [],
        },
      ],
      exports: [KafkaService],
    };
  }
}
