import { Global, Module } from '@nestjs/common';
import { KafkaService } from './kafka.service';
import { PaymentEventsConsumer } from './payment-events.consumer';
import { OrdersModule } from '../orders/orders.module';

@Global()
@Module({
  providers: [KafkaService, PaymentEventsConsumer],
  exports: [KafkaService],
})
export class KafkaModule {}
