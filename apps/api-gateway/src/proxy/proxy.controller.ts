import {
  All,
  Controller,
  Req,
  Res,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ProxyService } from './proxy.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt.guard';

// Public routes — no auth required
const PUBLIC_ROUTES: Array<{ method: string; pattern: RegExp }> = [
  { method: 'POST', pattern: /^\/api\/v1\/auth\/(register|login|refresh)$/ },
  { method: 'GET', pattern: /^\/api\/v1\/products(\?.*)?$/ },
  { method: 'GET', pattern: /^\/api\/v1\/products\/[^/]+$/ },
  { method: 'GET', pattern: /^\/api\/v1\/categories(\?.*)?$/ },
  { method: 'POST', pattern: /^\/api\/v1\/payments\/webhook\/stripe$/ },
  { method: 'GET', pattern: /^\/health$/ },
];

function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.some(
    (r) => (r.method === 'ALL' || r.method === method) && r.pattern.test(path),
  );
}

@Controller()
export class ProxyController {
  constructor(private readonly proxyService: ProxyService) {}

  @All('*')
  async proxy(@Req() req: Request, @Res() res: Response): Promise<void> {
    const isPublic = isPublicRoute(req.method, req.path);

    if (!isPublic) {
      const authResult = await this.proxyService.verifyToken(req);
      if (!authResult.valid) {
        res.status(HttpStatus.UNAUTHORIZED).json({
          success: false,
          message: authResult.message ?? 'Unauthorized',
          statusCode: 401,
        });
        return;
      }
      // Forward user info to downstream services
      req.headers['x-user-id'] = authResult.userId;
      req.headers['x-user-email'] = authResult.userEmail;
      req.headers['x-user-role'] = authResult.userRole;
    }

    await this.proxyService.forward(req, res);
  }
}
