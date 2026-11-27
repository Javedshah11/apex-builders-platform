import {
  Controller,
  Get,
  Inject,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { RedisService } from '../redis/redis.service.js';
import { ConfigService } from '@nestjs/config';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Optional() @Inject(ConfigService) private readonly config?: ConfigService,
  ) {}

  @Get()
  async check() {
    const [postgres, redis] = await Promise.allSettled([
      this.database.ping(),
      this.redis.ping(),
    ]);
    const healthy =
      postgres.status === 'fulfilled' && redis.status === 'fulfilled';
    if (this.config?.get('NODE_ENV') === 'production') {
      if (!healthy)
        throw new ServiceUnavailableException('Service unavailable');
      return { status: 'ok' };
    }
    const result = {
      status: healthy ? 'ok' : 'error',
      api: 'up',
      postgres: postgres.status === 'fulfilled' ? 'up' : 'down',
      redis: redis.status === 'fulfilled' ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
    if (!healthy) throw new ServiceUnavailableException(result);
    return result;
  }
}
