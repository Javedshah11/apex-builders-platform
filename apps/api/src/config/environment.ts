export function validateEnvironment(input: Record<string, unknown>) {
  const required = (key: string): string => {
    const value = input[key];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Configuration: ${key} is required`);
    }
    return value.trim();
  };
  const port = (key: string): number => {
    const value = required(key);
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
      throw new Error(`Configuration: ${key} must be a port from 1 to 65535`);
    }
    return Number(value);
  };
  const databaseUrl = required('DATABASE_URL');
  try {
    const parsed = new URL(databaseUrl);
    if (
      !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
      !parsed.hostname ||
      parsed.pathname.length < 2
    ) {
      throw new Error();
    }
  } catch {
    throw new Error(
      'Configuration: DATABASE_URL must be a PostgreSQL connection URL',
    );
  }
  const nodeEnv = required('NODE_ENV');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error(
      'Configuration: NODE_ENV must be development, test, or production',
    );
  }
  if (nodeEnv === 'production') {
    try {
      const origin = new URL(required('ADMIN_ORIGIN'));
      if (origin.protocol !== 'https:' || origin.origin !== input.ADMIN_ORIGIN)
        throw new Error();
    } catch {
      throw new Error(
        'Configuration: ADMIN_ORIGIN must be an exact HTTPS origin in production',
      );
    }
  }
  return {
    ...input,
    PORT: port('PORT'),
    DATABASE_URL: databaseUrl,
    REDIS_HOST: required('REDIS_HOST'),
    REDIS_PORT: port('REDIS_PORT'),
    NODE_ENV: nodeEnv,
  };
}
