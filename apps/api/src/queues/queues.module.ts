import { Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module.js';
import { QueuesService } from './queues.service.js';

@Module({
  imports: [RedisModule],
  providers: [QueuesService],
  exports: [QueuesService],
})
export class QueuesModule {}
