import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';
import { configureApplication } from './setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApplication(app);
  const config = app.get(ConfigService);
  await app.listen(
    config.getOrThrow<number>('PORT'),
    config.get<string>('API_BIND_HOST') ??
      (config.get('NODE_ENV') === 'production' ? '127.0.0.1' : '::'),
  );
}
await bootstrap();
