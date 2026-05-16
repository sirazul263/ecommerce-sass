import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload, UserRole } from '@ecommerce/shared-types';

@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.create(user.sub, user.email, dto);
  }

  @Get()
  findMyOrders(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.ordersService.findByUser(user.sub, page, limit);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    const userId = user.role === UserRole.ADMIN ? undefined : user.sub;
    return this.ordersService.findOne(id, userId);
  }

  @Delete(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.ordersService.cancelOrder(id, user.sub);
  }

  // Admin endpoints
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get('admin/all')
  findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
  ) {
    return this.ordersService.findAll(page, limit, status);
  }

  // Internal: called by payment-service to update order status
  @Post('internal/status')
  updateStatus(
    @Body()
    body: {
      orderId: string;
      status: 'PROCESSING' | 'CANCELLED';
      paymentId?: string;
      paymentStatus?: string;
    },
  ) {
    return this.ordersService.updateStatusFromPayment(
      body.orderId,
      body.status,
      body.paymentId,
      body.paymentStatus,
    );
  }

  // Internal: called by admin-service to mark as confirmed
  @Post('internal/confirm')
  markConfirmed(@Body() body: { orderId: string }) {
    return this.ordersService.markAsConfirmed(body.orderId);
  }
}
