import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { validateEnvironment } from '../apps/api/src/config/environment.ts';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const flags = new Set(process.argv.slice(2));
export function readEnvironment(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}
export function packageVersion(requireFromApp, name) {
  // CLI-only and type-only packages have no resolvable runtime entry point.
  const manifestPath = join(
    dirname(requireFromApp.resolve('./package.json')),
    'node_modules',
    name,
    'package.json',
  );
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (manifest.name === name) return manifest.version;
  }
  let directory = dirname(requireFromApp.resolve(name));
  while (directory !== dirname(directory)) {
    const path = join(directory, 'package.json');
    if (existsSync(path)) {
      const manifest = JSON.parse(readFileSync(path, 'utf8'));
      if (manifest.name === name) return manifest.version;
    }
    directory = dirname(directory);
  }
  throw new Error(`Package metadata missing: ${name}`);
}
export async function audit() {
  let failures = 0;
  const report = (ok, label) => {
    console.log(`[${ok ? 'OK' : 'FAIL'}] ${label}`);
    if (!ok) failures++;
  };
  const apiRequire = createRequire(join(root, 'apps/api/package.json'));
  const webRequire = createRequire(join(root, 'apps/web/package.json'));
  for (const [app, requireFromApp] of [
    ['api', apiRequire],
    ['web', webRequire],
  ]) {
    const manifest = JSON.parse(
      readFileSync(join(root, `apps/${app}/package.json`), 'utf8'),
    );
    for (const dependency of Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies,
    })) {
      try {
        const version = packageVersion(requireFromApp, dependency);
        if (flags.has('--inventory'))
          console.log(`${app}: ${dependency}@${version}`);
      } catch {
        report(
          false,
          `${app}: missing dependency ${dependency}; run pnpm run setup`,
        );
      }
    }
    const tsconfig = JSON.parse(
      readFileSync(join(root, `apps/${app}/tsconfig.json`), 'utf8'),
    );
    report(
      tsconfig.compilerOptions.strict === true,
      `${app}: strict TypeScript configuration`,
    );
    report(
      Boolean(manifest.scripts.build && manifest.scripts.typecheck),
      `${app}: build and typecheck commands configured`,
    );
  }
  report(
    existsSync(join(root, 'node_modules/.pnpm/lock.yaml')),
    'Workspace dependency installation',
  );
  report(
    existsSync(join(root, 'apps/web/next.config.ts')),
    'Next.js configuration present',
  );
  report(
    existsSync(join(root, 'apps/api/nest-cli.json')),
    'NestJS configuration present',
  );
  for (const path of ['apps/api/.env', 'apps/web/.env.local']) {
    const result = spawnSync('git', ['check-ignore', '--quiet', path], {
      cwd: root,
    });
    report(result.status === 0, `${path} is ignored by Git`);
  }
  let config;
  try {
    config = validateEnvironment({
      ...readEnvironment(join(root, 'apps/api/.env')),
      ...process.env,
    });
    report(true, 'Backend environment validation (values redacted)');
    const dbUrl = new URL(config.DATABASE_URL);
    report(
      ['127.0.0.1', 'localhost'].includes(dbUrl.hostname) &&
        dbUrl.port === '5435' &&
        Number(config.PORT) === 4000 &&
        ['127.0.0.1', 'localhost'].includes(config.REDIS_HOST) &&
        config.REDIS_PORT === 6385,
      'Local service addresses match APEX ports 4000 / 5435 / 6385',
    );
  } catch {
    report(
      false,
      'Backend environment missing or invalid; see apps/api/.env.example',
    );
  }
  const webEnv = {
    ...readEnvironment(join(root, 'apps/web/.env')),
    ...readEnvironment(join(root, 'apps/web/.env.local')),
  };
  report(
    !Object.keys(webEnv).some((key) =>
      /DATABASE|PASSWORD|SECRET|PRIVATE_KEY|REDIS/.test(key),
    ),
    'Frontend environment contains no backend credential settings',
  );
  try {
    const site = new URL(
      webEnv.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
    );
    report(
      ['http:', 'https:'].includes(site.protocol),
      'Public frontend origin is a valid HTTP URL',
    );
  } catch {
    report(false, 'NEXT_PUBLIC_SITE_URL must be an HTTP URL');
  }

  if (config && (flags.has('--services') || flags.has('--migrations'))) {
    const { Pool } = apiRequire('pg');
    const pool = new Pool({
      connectionString: config.DATABASE_URL,
      connectionTimeoutMillis: 2000,
      query_timeout: 2500,
      statement_timeout: 2000,
    });
    pool.on('error', () => {});
    try {
      const result = await pool.query('SELECT current_database() AS database');
      report(
        result.rows[0].database ===
          new URL(config.DATABASE_URL).pathname.slice(1),
        'PostgreSQL actual authenticated query',
      );
      if (flags.has('--migrations')) {
        const journal = JSON.parse(
          readFileSync(
            join(root, 'apps/api/drizzle/meta/_journal.json'),
            'utf8',
          ),
        );
        const applied = await pool.query(
          'SELECT hash FROM apex_migrations.journal ORDER BY created_at',
        );
        const hashes = new Set(applied.rows.map((row) => row.hash));
        const localHashes = journal.entries.map((entry) =>
          createHash('sha256')
            .update(
              readFileSync(
                join(root, `apps/api/drizzle/${entry.tag}.sql`),
                'utf8',
              ),
            )
            .digest('hex'),
        );
        report(
          localHashes.every((hash) => hashes.has(hash)) &&
            hashes.size === localHashes.length,
          `Migration history: ${applied.rows.length} applied / ${localHashes.length} local; hashes match`,
        );
      }
    } catch {
      report(
        false,
        'PostgreSQL query or migration history failed; check services and pnpm db:migrate',
      );
    } finally {
      await pool.end();
    }
    if (flags.has('--services')) {
      const Redis = apiRequire('ioredis').Redis;
      const client = new Redis({
        host: config.REDIS_HOST,
        port: config.REDIS_PORT,
        lazyConnect: true,
        connectTimeout: 2000,
        commandTimeout: 2000,
        maxRetriesPerRequest: 0,
        retryStrategy: () => null,
      });
      client.on('error', () => {});
      try {
        await client.connect();
        report(
          (await client.ping()) === 'PONG',
          'Redis actual connection: PONG',
        );
      } catch {
        report(false, 'Redis connection failed');
      } finally {
        client.disconnect();
      }
    }
  }
  if (flags.has('--http')) {
    try {
      const response = await fetch('http://localhost:4000/api/health', {
        signal: AbortSignal.timeout(5000),
      });
      const health = await response.json();
      report(
        response.ok &&
          health.status === 'ok' &&
          health.postgres === 'up' &&
          health.redis === 'up',
        'API /api/health reports real dependency readiness',
      );
    } catch {
      report(false, 'API HTTP check failed; run pnpm dev');
    }
    try {
      const response = await fetch('http://localhost:3000', {
        signal: AbortSignal.timeout(45000),
      });
      report(
        response.ok && (await response.text()).includes('APEX'),
        'Frontend HTTP response on port 3000',
      );
    } catch {
      report(false, 'Frontend HTTP check failed; run pnpm dev');
    }
  }
  console.log(
    `Environment audit: ${failures === 0 ? 'PASS' : `${failures} failure(s)`}`,
  );
  return failures === 0 ? 0 : 1;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    process.exitCode = await audit();
  } catch {
    console.error(
      '[FAIL] Environment audit could not finish. Check installed dependencies and workspace files.',
    );
    process.exitCode = 1;
  }
}
