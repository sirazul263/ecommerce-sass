import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationConsumer } from './notification/notification.consumer';
import { EmailService } from './email/email.service';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    HealthModule,
  ],
  providers: [NotificationConsumer, EmailService],
})
export class AppModule {}
