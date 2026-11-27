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
    if (!/^[a-f0-9]{64}$/i.test(required('APEX_SECURITY_KEY')))
      throw new Error(
        'Configuration: APEX_SECURITY_KEY must be a private 32-byte hex key',
      );
    if (
      input.DATABASE_SSL_MODE !== 'verify-full' ||
      !Buffer.from(required('DATABASE_CA_BASE64'), 'base64')
        .toString()
        .includes('BEGIN CERTIFICATE')
    )
      throw new Error(
        'Configuration: verified PostgreSQL TLS and CA are required',
      );
    const dbParams = new URL(databaseUrl).searchParams;
    if (
      ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert'].some((k) =>
        dbParams.has(k),
      )
    )
      throw new Error(
        'Configuration: configure database TLS through dedicated verified settings',
      );
    if (input.REDIS_TLS !== 'true' || required('REDIS_PASSWORD').length < 20)
      throw new Error(
        'Configuration: authenticated Redis TLS is required in production',
      );
  }
  if (
    input.PRIVACY_EXECUTION_ENABLED !== undefined &&
    (typeof input.PRIVACY_EXECUTION_ENABLED !== 'string' ||
      !['true', 'false'].includes(input.PRIVACY_EXECUTION_ENABLED))
  )
    throw new Error('Configuration: invalid privacy execution setting');
  if (
    input.TRUST_PROXY_CIDRS &&
    (typeof input.TRUST_PROXY_CIDRS !== 'string' ||
      input.TRUST_PROXY_CIDRS.split(',').some(
        (v) =>
          !/^(?:loopback|[0-9a-fA-F:.]+(?:\/\d{1,3})?)$/.test(v.trim()) ||
          ['0.0.0.0/0', '::/0', '0.0.0.0', '::'].includes(v.trim()),
      ))
  )
    throw new Error(
      'Configuration: restrict TRUST_PROXY_CIDRS to explicit trusted proxy networks',
    );
  return {
    ...input,
    PORT: port('PORT'),
    DATABASE_URL: databaseUrl,
    REDIS_HOST: required('REDIS_HOST'),
    REDIS_PORT: port('REDIS_PORT'),
    NODE_ENV: nodeEnv,
  };
}
