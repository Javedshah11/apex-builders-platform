import { type INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import type { NestExpressApplication } from '@nestjs/platform-express';

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(helmet());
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
