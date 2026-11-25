import { createInterface, emitKeypressEvents } from 'node:readline';
import { loadEnvFile } from 'node:process';
import { createRequire } from 'node:module';
import { bootstrapInitial } from '../apps/api/src/auth/password.ts';
import { validateEnvironment } from '../apps/api/src/config/environment.ts';

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error(
    'Bootstrap requires an interactive terminal; passwords cannot be supplied by flags or pipes.',
  );
  process.exit(1);
}
try {
  loadEnvFile(new URL('../apps/api/.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const config = validateEnvironment(process.env);
const require = createRequire(
  new URL('../apps/api/package.json', import.meta.url),
);
const { Pool } = require('pg');
function usernamePrompt() {
  return new Promise((resolve) => {
    const reader = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    reader.question('Initial Super Admin username: ', (value) => {
      reader.close();
      resolve(value.trim().toLowerCase());
    });
  });
}
function hidden(prompt) {
  return new Promise((resolve, reject) => {
    process.stdout.write(prompt);
    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    let value = '';
    const finish = () => {
      process.stdin.off('keypress', handler);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    function handler(character, key = {}) {
      if (key.ctrl && key.name === 'c') {
        finish();
        reject(new Error('Bootstrap cancelled.'));
      } else if (key.name === 'return') {
        finish();
        resolve(value);
      } else if (key.name === 'backspace') {
        value = Array.from(value).slice(0, -1).join('');
      } else if (
        character &&
        !key.ctrl &&
        !key.meta &&
        !character.includes('\u001b') &&
        value.length < 200
      )
        value += character;
    }
    process.stdin.on('keypress', handler);
  });
}
const pool = new Pool({
  connectionString: config.DATABASE_URL,
  connectionTimeoutMillis: 3000,
});
try {
  const username = await usernamePrompt();
  const password = await hidden('Password (hidden, minimum 15 characters): ');
  const confirmation = await hidden('Confirm password (hidden): ');
  if (password !== confirmation)
    throw new Error('Passwords do not match. Nothing was created.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await bootstrapInitial(client, username, password);
    await client.query('COMMIT');
    console.log(
      'Initial Super Admin created. Sign in at http://localhost:3000/admin/login.',
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error(
    error.message?.startsWith('Password') ||
      error.message?.startsWith('Initial') ||
      error.message?.startsWith('Username') ||
      error.message?.startsWith('Bootstrap')
      ? error.message
      : 'Bootstrap failed. Check configuration, migrations and database availability.',
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
