import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigurationModule } from './config/configuration.module.js';
import { DatabaseModule } from './database/database.module.js';
import { RedisModule } from './redis/redis.module.js';
import { QueuesModule } from './queues/queues.module.js';
import { HealthModule } from './health/health.module.js';
import { PortfolioModule } from './portfolio/portfolio.module.js';
import { AuthModule } from './auth/auth.module.js';
import { PropertyModule } from './property/property.module.js';
import { CrmModule } from './crm/crm.module.js';

@Module({
  imports: [
    ConfigurationModule,
    DatabaseModule,
    RedisModule,
    QueuesModule,
    HealthModule,
    PortfolioModule,
    AuthModule,
    PropertyModule,
    CrmModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
