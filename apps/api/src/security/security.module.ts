import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { RateService } from './rate.js';
import { SecurityService } from './security.service.js';
import { MAIL_TRANSPORT, DisabledMailTransport } from './transport.js';
@Module({
  imports: [ConfigModule, DatabaseModule, RedisModule],
  providers: [
    RateService,
    SecurityService,
    { provide: MAIL_TRANSPORT, useClass: DisabledMailTransport },
  ],
  exports: [RateService, SecurityService],
})
export class SecurityModule {}
