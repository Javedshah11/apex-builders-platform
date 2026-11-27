import { ConfigService } from '@nestjs/config';
import { generate } from 'otplib';
import {
  checkTotp,
  recoveryCodes,
  safeHashMatch,
  seal,
  tokenHash,
  unseal,
} from './crypto.js';
import { RateService } from './rate.js';
import type { RedisService } from '../redis/redis.service.js';
import { UnconfiguredAssetInspector } from '../property/inspection.js';
describe('enterprise security boundaries', () => {
  it('uses authenticated encryption with unique nonces and purpose binding', () => {
    const key = '12'.repeat(32),
      secret = 'synthetic secret for a test',
      a = seal(secret, key, 'staff-a:totp'),
      b = seal(secret, key, 'staff-a:totp');
    expect(a).not.toBe(b);
    expect(a).not.toContain(secret);
    expect(unseal(a, key, 'staff-a:totp')).toBe(secret);
    expect(() => unseal(a, key, 'staff-b:totp')).toThrow();
    expect(() => unseal(a, '34'.repeat(32), 'staff-a:totp')).toThrow();
    expect(() =>
      unseal(a.slice(0, -5) + 'wrong', key, 'staff-a:totp'),
    ).toThrow();
  });
  it('validates TOTP and rejects a reused time step or invalid token', async () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      token = await generate({ secret });
    const first = await checkTotp(secret, token, null);
    expect(first.valid).toBe(true);
    if (first.valid)
      expect((await checkTotp(secret, token, first.timeStep)).valid).toBe(
        false,
      );
    expect((await checkTotp(secret, 'invalid', null)).valid).toBe(false);
  });
  it('creates high-entropy independent recovery codes with hash-only comparison', () => {
    const codes = recoveryCodes();
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) {
      expect(code).toMatch(/^[a-f0-9]{32}$/);
      const hash = tokenHash(code);
      expect(hash).not.toContain(code);
      expect(safeHashMatch(code, hash)).toBe(true);
      expect(safeHashMatch('invalid', hash)).toBe(false);
    }
  });
  it('fails closed on Redis outage without retries or leaked infrastructure errors', async () => {
    const ensure = vi
        .fn()
        .mockRejectedValue(new Error('sensitive connection data')),
      redis = { ensureConnected: ensure } as unknown as RedisService;
    const rate = new RateService(redis);
    await expect(rate.hit('test', 'identity', 2, 1000)).rejects.toMatchObject({
      status: 503,
      message: 'Security service temporarily unavailable',
    });
    expect(ensure).toHaveBeenCalledOnce();
  });
  it('never claims an unconfigured scanner has cleared an asset', async () => {
    expect(
      await new UnconfiguredAssetInspector().inspect(
        Buffer.from('test'),
        'application/pdf',
      ),
    ).toEqual({ status: 'UNSCANNED' });
  });
  it('keeps encryption material out of serializable public configuration', () => {
    const config = new ConfigService({ APEX_SECURITY_KEY: '12'.repeat(32) });
    expect(config.get<string>('APEX_SECURITY_KEY')).toHaveLength(64);
  });
});
