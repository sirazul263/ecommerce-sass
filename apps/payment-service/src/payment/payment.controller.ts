import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '@ecommerce/shared-types';

@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // Stripe webhook — must receive raw body, no auth
  @Post('webhook/stripe')
  @HttpCode(HttpStatus.OK)
  async stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    if (!req.rawBody) {
      return { received: false };
    }
    await this.paymentService.handleStripeWebhook(req.rawBody, signature);
    return { received: true };
  }

  // Create payment intent for client-side Stripe Elements
  @UseGuards(JwtAuthGuard)
  @Post('intent')
  createIntent(
    @CurrentUser() user: JwtPayload,
    @Body()
    body: {
      orderId: string;
      amount: number;
      currency?: string;
    },
  ) {
    return this.paymentService.createPaymentIntent(
      body.orderId,
      user.sub,
      user.email,
      body.amount,
      body.currency,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('order/:orderId')
  getPaymentByOrder(@Param('orderId') orderId: string) {
    return this.paymentService.getPaymentByOrder(orderId);
  }
}
