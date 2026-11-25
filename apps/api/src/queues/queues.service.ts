import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisService } from '../redis/redis.service.js';

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly queues = new Map<string, Queue>();
  private readonly logger = new Logger(QueuesService.name);
  private nextLogAt = 0;

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async getQueue(name: string): Promise<Queue> {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(name))
      throw new Error('Invalid queue name');
    await this.redis.ensureConnected();
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, {
        connection: this.redis.client,
        prefix: 'apex',
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1_000 },
          removeOnComplete: { count: 1_000 },
          removeOnFail: { count: 1_000 },
        },
      });
      queue.on('error', () => {
        if (Date.now() >= this.nextLogAt) {
          this.logger.warn('Background queue connection unavailable');
          this.nextLogAt = Date.now() + 30_000;
        }
      });
      this.queues.set(name, queue);
    }
    return queue;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
  }
}
