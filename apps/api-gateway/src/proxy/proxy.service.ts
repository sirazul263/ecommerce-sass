import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { createProxyMiddleware, Options } from 'http-proxy-middleware';
import { JwtPayload } from '@ecommerce/shared-types';

interface TokenVerificationResult {
  valid: boolean;
  userId?: string;
  userEmail?: string;
  userRole?: string;
  message?: string;
}

type ServiceRoute = {
  pattern: RegExp;
  target: string;
};

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);
  private readonly routes: ServiceRoute[];

  constructor(
    private readonly config: ConfigService,
    private readonly jwtService: JwtService,
  ) {
    this.routes = [
      {
        pattern: /^\/api\/v1\/auth/,
        target: this.config.getOrThrow('AUTH_SERVICE_URL'),
      },
      {
        pattern: /^\/api\/v1\/(products|categories)/,
        target: this.config.getOrThrow('PRODUCT_SERVICE_URL'),
      },
      {
        pattern: /^\/api\/v1\/orders/,
        target: this.config.getOrThrow('ORDER_SERVICE_URL'),
      },
      {
        pattern: /^\/api\/v1\/payments/,
        target: this.config.getOrThrow('PAYMENT_SERVICE_URL'),
      },
      {
        pattern: /^\/api\/v1\/admin/,
        target: this.config.getOrThrow('ADMIN_SERVICE_URL'),
      },
    ];
  }

  async verifyToken(req: Request): Promise<TokenVerificationResult> {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.cookies?.['accessToken'];

    if (!token) {
      return { valid: false, message: 'No token provided' };
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      return {
        valid: true,
        userId: payload.sub,
        userEmail: payload.email,
        userRole: payload.role,
      };
    } catch {
      return { valid: false, message: 'Invalid or expired token' };
    }
  }

  async forward(req: Request, res: Response): Promise<void> {
    const route = this.routes.find((r) => r.pattern.test(req.path));

    if (!route) {
      res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.path}`,
        statusCode: 404,
      });
      return;
    }

    const options: Options = {
      target: route.target,
      changeOrigin: true,
      on: {
        error: (err, _req, _res) => {
          this.logger.error(`Proxy error → ${route.target}: ${err.message}`);
          if (!res.headersSent) {
            res.status(502).json({
              success: false,
              message: 'Service temporarily unavailable',
              statusCode: 502,
            });
          }
        },
        proxyReq: (proxyReq) => {
          this.logger.log(
            `→ ${req.method} ${req.path} → ${route.target}`,
          );
          // Remove auth header from downstream; use x-user-* headers instead
          proxyReq.removeHeader('x-forwarded-for');
        },
      },
    };

    const proxy = createProxyMiddleware(options);
    proxy(req, res, (err) => {
      if (err) {
        this.logger.error('Proxy middleware error', err);
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: 'Internal proxy error' });
        }
      }
    });
  }
}
