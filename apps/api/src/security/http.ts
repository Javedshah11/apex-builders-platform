import {
  ArgumentsHost,
  Catch,
  type CanActivate,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { RateService } from './rate.js';
@Injectable()
export class PublicRateGuard implements CanActivate {
  constructor(@Inject(RateService) private readonly rate: RateService) {}
  async canActivate(c: ExecutionContext) {
    const r = c.switchToHttp().getRequest<Request>();
    if (r.method === 'POST' && r.path.startsWith('/api/auth/mfa/'))
      await this.rate.hit('mfa-ip', r.ip ?? 'unknown', 60, 300000);
    else if (r.method === 'POST' && r.path === '/api/auth/recovery/complete')
      await this.rate.hit(
        'recovery-complete-ip',
        r.ip ?? 'unknown',
        30,
        300000,
      );
    else if (
      r.method === 'POST' &&
      /^\/api\/(inquiries|appointments)$/.test(r.path)
    )
      await this.rate.hit(
        'public-' + r.path.split('/').pop(),
        r.ip ?? 'unknown',
        30,
        60000,
      );
    else if (
      ['GET', 'HEAD'].includes(r.method) &&
      /^\/api\/(projects|media)(\/|$)/.test(r.path)
    )
      await this.rate.hit('public-read', r.ip ?? 'unknown', 600, 60000);
    return true;
  }
}
@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('SafeHttp');
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;
    const status = error instanceof HttpException ? error.getStatus() : 500,
      requestId = randomUUID();
    if (status >= 500)
      this.logger.error({ event: 'http.request_failed', status, requestId });
    const result = error instanceof HttpException ? error.getResponse() : null;
    const message =
      status >= 500
        ? 'Service temporarily unavailable'
        : typeof result === 'string'
          ? result
          : ((result as { message?: unknown })?.message ?? 'Request rejected');
    response.set({ 'Cache-Control': 'no-store', 'X-Request-Id': requestId });
    response.status(status).json({ statusCode: status, message, requestId });
  }
}
