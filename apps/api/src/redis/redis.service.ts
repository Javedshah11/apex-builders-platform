import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  readonly client: Redis;
  private readonly logger = new Logger(RedisService.name);
  private connecting?: Promise<void>;
  private nextConnectAt = 0;
  private nextLogAt = 0;
  private stopping = false;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.client = new Redis({
      host: config.getOrThrow<string>('REDIS_HOST'),
      port: config.getOrThrow<number>('REDIS_PORT'),
      password: config.get<string>('REDIS_PASSWORD') || undefined,
      ...(config.get('REDIS_TLS') === 'true'
        ? {
            tls: {
              rejectUnauthorized: true,
              servername: config.getOrThrow<string>('REDIS_HOST'),
            },
          }
        : {}),
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 2_000,
      commandTimeout: 2_000,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => (attempt <= 3 ? attempt * 200 : null),
    });
    this.client.on('error', () => {
      if (!this.stopping && Date.now() >= this.nextLogAt) {
        this.logger.warn('Redis connection unavailable');
        this.nextLogAt = Date.now() + 30_000;
      }
    });
  }

  async onModuleInit(): Promise<void> {
    // Keep HTTP available to report 503 during a dependency outage.
    await this.ensureConnected().catch(() => undefined);
  }

  async ensureConnected(): Promise<void> {
    if (this.stopping) throw new Error('Redis is shutting down');
    if (this.client.status === 'ready') return;
    if (this.connecting) return this.connecting;
    if (
      Date.now() < this.nextConnectAt ||
      !['wait', 'end'].includes(this.client.status)
    ) {
      throw new Error('Redis unavailable');
    }
    this.nextConnectAt = Date.now() + 30_000;
    this.connecting = this.client.connect().then(() => undefined);
    try {
      await this.connecting;
    } finally {
      this.connecting = undefined;
    }
  }

  async ping(): Promise<void> {
    await this.ensureConnected();
    if ((await this.client.ping()) !== 'PONG')
      throw new Error('Unexpected Redis response');
  }

  onApplicationShutdown(): void {
    this.stopping = true;
    // No pending writes are buffered; disconnect cancels reconnect timers immediately.
    this.client.disconnect();
  }
}
