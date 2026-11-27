import { validateEnvironment } from './environment.js';
const valid = {
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:secret@localhost:5435/test',
  REDIS_HOST: 'localhost',
  REDIS_PORT: '6385',
  NODE_ENV: 'test',
};
describe('environment validation', () => {
  it.each([undefined, 'http://apex.example.com', 'https://apex.example.com/'])(
    'rejects invalid production admin origin %s',
    (origin) => {
      expect(() =>
        validateEnvironment({
          ...valid,
          NODE_ENV: 'production',
          ADMIN_ORIGIN: origin,
        }),
      ).toThrow('ADMIN_ORIGIN');
    },
  );
  it('accepts an exact HTTPS production admin origin', () => {
    expect(
      validateEnvironment({
        ...valid,
        NODE_ENV: 'production',
        ADMIN_ORIGIN: 'https://apex.example.com',
        APEX_SECURITY_KEY: 'ab'.repeat(32),
        DATABASE_SSL_MODE: 'verify-full',
        DATABASE_CA_BASE64: Buffer.from(
          '-----BEGIN CERTIFICATE-----test',
        ).toString('base64'),
        REDIS_TLS: 'true',
        REDIS_PASSWORD: 'synthetic-test-password-2026',
      }).NODE_ENV,
    ).toBe('production');
  });
  it('converts ports into numbers', () => {
    expect(validateEnvironment(valid)).toMatchObject({
      PORT: 4000,
      REDIS_PORT: 6385,
    });
  });
  it.each(['PORT', 'DATABASE_URL', 'REDIS_HOST', 'REDIS_PORT', 'NODE_ENV'])(
    'requires %s',
    (key) => {
      expect(() => validateEnvironment({ ...valid, [key]: '' })).toThrow(key);
    },
  );
  it.each(['0', '65536', '4abc', '1.5'])('rejects invalid port %s', (value) => {
    expect(() => validateEnvironment({ ...valid, REDIS_PORT: value })).toThrow(
      'REDIS_PORT',
    );
  });
  it('does not leak an invalid connection string', () => {
    expect(() =>
      validateEnvironment({
        ...valid,
        DATABASE_URL: 'https://user:secret@localhost',
      }),
    ).toThrow(
      'Configuration: DATABASE_URL must be a PostgreSQL connection URL',
    );
  });
});
