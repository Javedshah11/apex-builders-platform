import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { DatabaseModule } from './database.module.js';
import { DatabaseService } from './database.service.js';
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  end: vi.fn(),
  on: vi.fn(),
  pool: vi.fn(),
}));
vi.mock('pg', () => ({
  Pool: class {
    constructor(options: unknown) {
      mocks.pool(options);
    }
    query = mocks.query;
    end = mocks.end;
    on = mocks.on;
  },
}));
describe('DatabaseModule', () => {
  beforeEach(() => vi.clearAllMocks());
  it('exports the pooled Drizzle provider and closes its pool', async () => {
    const module = await Test.createTestingModule({ imports: [DatabaseModule] })
      .useMocker((token) =>
        token === ConfigService
          ? new ConfigService({ DATABASE_URL: 'postgresql://local/test' })
          : undefined,
      )
      .compile();
    const database = module.get(DatabaseService);
    expect(database.db).toBeDefined();
    expect(mocks.pool).toHaveBeenCalledWith(
      expect.objectContaining({ max: 10, connectionTimeoutMillis: 2000 }),
    );
    await database.ping();
    expect(mocks.query).toHaveBeenCalledWith('SELECT 1');
    mocks.query.mockRejectedValueOnce(new Error('offline'));
    await expect(database.ping()).rejects.toThrow('offline');
    await module.close();
    expect(mocks.end).toHaveBeenCalledOnce();
  });
});
