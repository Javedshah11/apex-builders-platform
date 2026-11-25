import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
try {
  loadEnvFile(new URL('../apps/api/.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const require = createRequire(
  new URL('../apps/api/package.json', import.meta.url),
);
const { Pool } = require('pg');
const api = 'http://localhost:4000/api';
test('live database-backed portfolio, filters and units', async () => {
  const response = await fetch(api + '/projects?category=Residential&limit=1');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.items.length, 1);
  assert.equal(result.total, 2);
  assert.equal(result.items[0].category, 'Residential');
  assert.equal((await fetch(api + '/projects?limit=500')).status, 400);
  assert.equal((await fetch(api + '/projects/nonexistent')).status, 404);
  const detail = await (
    await fetch(api + '/projects/apex-heights-residences')
  ).json();
  assert.equal(detail.amenities.length, 6);
  assert.equal(detail.buildings.length, 1);
  const units = await (
    await fetch(
      api +
        '/projects/apex-heights-residences/units?type=2-bedroom%20apartment',
    )
  ).json();
  assert.equal(units.items.length, 1);
  assert.equal(units.items[0].price, null);
});
test('persist inquiries and appointments, deduplicate and reject invalid requests', async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const created = [];
  const email = `phase2-${randomUUID()}@example.com`;
  const post = (path, body) =>
    fetch(api + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    for (const path of ['/inquiries', '/appointments']) {
      const body = {
        requestKey: randomUUID(),
        name: 'Phase two test',
        email,
        interest: 'Apex Grand Mall',
        projectSlug: 'apex-grand-mall',
        consent: true,
        ...(path === '/appointments' ? { visitDate: '2099-01-01' } : {}),
      };
      const response = await post(path, body);
      assert.equal(response.status, 201);
      const result = await response.json();
      created.push(result.reference);
      const stored = await pool.query(
        'SELECT email,kind FROM apex.customer_submissions WHERE id=$1',
        [result.reference],
      );
      assert.equal(stored.rows[0].email, email);
      assert.equal(
        stored.rows[0].kind,
        path === '/appointments' ? 'appointment' : 'inquiry',
      );
      const retry = await (await post(path, body)).json();
      assert.equal(retry.reference, result.reference);
      assert.equal((await post(path, { ...body, consent: false })).status, 400);
    }
    assert.equal((await fetch(api + '/inquiries')).status, 404);
  } finally {
    for (const id of created)
      await pool.query(
        'DELETE FROM apex.customer_submissions WHERE id=$1 AND email=$2',
        [id, email],
      );
    await pool.end();
  }
});
