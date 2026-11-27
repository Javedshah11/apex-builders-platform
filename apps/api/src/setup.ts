import { type INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix('api');
  const config = app.get(ConfigService),
    production = config.get('NODE_ENV') === 'production';
  (app as NestExpressApplication).set(
    'trust proxy',
    config
      .get<string>('TRUST_PROXY_CIDRS')
      ?.split(',')
      .map((s) => s.trim()) ?? false,
  );
  app.use(
    helmet({
      strictTransportSecurity: production ? { maxAge: 31536000 } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  const origins = production
    ? [
        config.get<string>('ADMIN_ORIGIN'),
        config.get<string>('PUBLIC_ORIGIN'),
      ].filter(Boolean)
    : [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3100',
      ];
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allowed?: boolean) => void,
    ) => callback(null, !origin || origins.includes(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  (app as NestExpressApplication).useBodyParser('json', { limit: '9mb' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
}
