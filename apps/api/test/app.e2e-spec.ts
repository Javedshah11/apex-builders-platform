import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { HealthModule } from '../src/health/health.module.js';
import { DatabaseService } from '../src/database/database.service.js';
import { RedisService } from '../src/redis/redis.service.js';
import { configureApplication } from '../src/setup.js';

describe('GET /api/health', () => {
  let app: INestApplication;
  const database = { ping: vi.fn() };
  const redis = { ping: vi.fn() };

  beforeEach(async () => {
    database.ping.mockReset().mockResolvedValue(undefined);
    redis.ping.mockReset().mockResolvedValue(undefined);
    const moduleFixture = await Test.createTestingModule({
      imports: [HealthModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(database)
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApplication(app);
    await app.init();
  });

  it('returns 200 only when both dependency probes succeed', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      api: 'up',
      postgres: 'up',
      redis: 'up',
    });
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
    expect(database.ping).toHaveBeenCalledOnce();
    expect(redis.ping).toHaveBeenCalledOnce();
  });

  it.each(['postgres', 'redis', 'both'])(
    'returns sanitized 503 when %s fails',
    async (dependency) => {
      if (dependency !== 'redis')
        database.ping.mockRejectedValue(new Error('postgresql://secret'));
      if (dependency !== 'postgres')
        redis.ping.mockRejectedValue(new Error('private host'));
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .expect(503);
      expect(response.body).toMatchObject({
        status: 'error',
        api: 'up',
        postgres: dependency === 'redis' ? 'up' : 'down',
        redis: dependency === 'postgres' ? 'up' : 'down',
      });
      expect(response.text).not.toMatch(/secret|private host/);
    },
  );

  afterEach(async () => {
    await app.close();
  });
});
