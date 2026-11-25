import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service.js';
const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  ping: vi.fn(),
  disconnect: vi.fn(),
  options: vi.fn(),
}));
vi.mock('ioredis', () => ({
  Redis: class {
    status = 'wait';
    constructor(options: unknown) {
      mocks.options(options);
    }
    on = vi.fn();
    connect = mocks.connect;
    ping = mocks.ping;
    disconnect = mocks.disconnect;
  },
}));
describe('RedisService', () => {
  let service: RedisService;
  beforeEach(() => {
    vi.resetAllMocks();
    service = new RedisService(
      new ConfigService({ REDIS_HOST: 'localhost', REDIS_PORT: 6385 }),
    );
  });
  it('bounds retries and disables offline command buffering', () => {
    const options = mocks.options.mock.calls[0][0];
    expect(options).toMatchObject({
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      commandTimeout: 2000,
    });
    expect(options.retryStrategy(3)).toBe(600);
    expect(options.retryStrategy(4)).toBeNull();
  });
  it('shares concurrent connection attempts and performs a real command', async () => {
    mocks.connect.mockResolvedValue(undefined);
    await Promise.all([service.ensureConnected(), service.ensureConnected()]);
    expect(mocks.connect).toHaveBeenCalledOnce();
    service.client.status = 'ready';
    mocks.ping.mockResolvedValue('PONG');
    await service.ping();
    expect(mocks.ping).toHaveBeenCalledOnce();
    mocks.ping.mockResolvedValue('unexpected');
    await expect(service.ping()).rejects.toThrow('Unexpected Redis response');
  });
  it('reports startup failure without a tight reconnect loop, then allows recovery', async () => {
    vi.useFakeTimers();
    try {
      mocks.connect.mockRejectedValueOnce(new Error('offline'));
      await service.onModuleInit();
      await expect(service.ping()).rejects.toThrow('Redis unavailable');
      expect(mocks.connect).toHaveBeenCalledOnce();
      vi.advanceTimersByTime(30_001);
      mocks.connect.mockResolvedValue(undefined);
      await service.ensureConnected();
      expect(mocks.connect).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it('cancels reconnection on shutdown', async () => {
    service.onApplicationShutdown();
    expect(mocks.disconnect).toHaveBeenCalledOnce();
    await expect(service.ensureConnected()).rejects.toThrow('shutting down');
  });
});
