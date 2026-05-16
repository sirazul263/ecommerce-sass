import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  app.setGlobalPrefix('api/v1');
  const port = process.env.PORT ?? 3006;
  await app.listen(port);
  console.log(`Notification service running on port ${port}`);
}

bootstrap();
