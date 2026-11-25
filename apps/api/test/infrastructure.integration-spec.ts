import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { type INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';
import { RedisService } from '../src/redis/redis.service.js';
import { QueuesService } from '../src/queues/queues.service.js';
import { configureApplication } from '../src/setup.js';
describe('live infrastructure (requires local services and migrations)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApplication(app);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('queries PostgreSQL through Drizzle and sees the migrated schema', async () => {
    const result = await app
      .get(DatabaseService)
      .db.execute(
        sql`select exists (select 1 from information_schema.tables where table_schema = 'apex' and table_name = 'companies') as present`,
      );
    expect(result.rows[0].present).toBe(true);
  });
  it('pings Redis through the application provider', async () => {
    await expect(app.get(RedisService).ping()).resolves.toBeUndefined();
  });
  it('returns HTTP 200 through the real application', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(response.body).toMatchObject({
      postgres: 'up',
      redis: 'up',
      status: 'ok',
    });
  });
  it('preserves the sample API route under the API prefix', async () => {
    await request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Hello World!');
  });
  it('creates a BullMQ producer and round-trips one test job', async () => {
    const queue = await app.get(QueuesService).getQueue('infrastructure-check');
    const job = await queue.add('connectivity', { check: true });
    try {
      expect((await queue.getJob(job.id!))?.data).toEqual({ check: true });
    } finally {
      await job.remove();
    }
  });
});
