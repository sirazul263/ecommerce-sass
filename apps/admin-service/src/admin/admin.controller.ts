import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload, UserRole } from '@ecommerce/shared-types';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Post('orders/:id/confirm')
  @HttpCode(HttpStatus.OK)
  confirmOrder(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.adminService.confirmOrder(id, admin.sub);
  }

  @Post('orders/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelOrder(
    @Param('id') id: string,
    @CurrentUser() admin: JwtPayload,
    @Body('reason') reason: string,
  ) {
    return this.adminService.cancelOrder(id, admin.sub, reason ?? 'Admin cancellation');
  }

  @Get('dashboard')
  getDashboard() {
    return this.adminService.getDashboardStats();
  }

  @Get('logs')
  getLogs(@Query('page') page?: number, @Query('limit') limit?: number) {
    return this.adminService.getAdminLogs(page, limit);
  }
}
