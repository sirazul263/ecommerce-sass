import { Global, Module } from '@nestjs/common';
import { KafkaService } from './kafka.service';
import { OrderConfirmedConsumer } from './order-confirmed.consumer';

@Global()
@Module({
  providers: [KafkaService, OrderConfirmedConsumer],
  exports: [KafkaService],
})
export class KafkaModule {}
