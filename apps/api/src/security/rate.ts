import {
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import { RedisService } from '../redis/redis.service.js';

export const counterScript =
  "local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end;return n";
export async function consumeLimit(
  client: Pick<Redis, 'eval'>,
  bucket: string,
  identity: string,
  limit: number,
  ttlMs: number,
) {
  const key =
    'apex:limits:' +
    bucket +
    ':' +
    createHash('sha256').update(identity).digest('hex');
  const count = Number(await client.eval(counterScript, 1, key, ttlMs));
  if (!Number.isSafeInteger(count) || count < 1)
    throw new Error('Invalid counter');
  return count <= limit;
}
@Injectable()
export class RateService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}
  async hit(bucket: string, identity: string, limit: number, ttlMs: number) {
    try {
      await this.redis.ensureConnected();
      if (
        !(await consumeLimit(this.redis.client, bucket, identity, limit, ttlMs))
      )
        throw new HttpException('Too many requests. Try again later.', 429);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new ServiceUnavailableException(
        'Security service temporarily unavailable',
      );
    }
  }
}
