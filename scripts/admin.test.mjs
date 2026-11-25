import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import {
  hashPassword,
  bootstrapInitial,
  digest,
} from '../apps/api/src/auth/password.ts';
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
const origin = 'http://localhost:3000';
test('bootstrap creates atomically, refuses repeat, and leaves no real bootstrap account', async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT 1 FROM apex.admin_bootstrap UNION ALL SELECT 1 FROM apex.staff LIMIT 1',
    );
    if (existing.rowCount) {
      await assert.rejects(
        () =>
          bootstrapInitial(
            client,
            'test_bootstrap',
            'A unique bootstrap test passphrase 2026!',
          ),
        /no longer available/,
      );
    } else {
      const id = await bootstrapInitial(
        client,
        'test_bootstrap',
        'A unique bootstrap test passphrase 2026!',
      );
      assert.ok(id);
      await assert.rejects(
        () =>
          bootstrapInitial(
            client,
            'other_bootstrap',
            'A unique bootstrap test passphrase 2026!',
          ),
        /no longer available/,
      );
    }
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
});
test('real staff authentication, RBAC, CSRF, revocation, expiry and audit lifecycle', async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const suffix = randomUUID().replaceAll('-', '');
  const username = 'test_' + suffix;
  const pass = 'A unique administrative test passphrase 2026!';
  const ids = [];
  const names = [username];
  const call = async (
    path,
    { method = 'GET', body, cookie, csrf, requestOrigin = origin } = {},
  ) => {
    const response = await fetch(api + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        origin: requestOrigin,
        ...(cookie ? { cookie } : {}),
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      body: await response.json(),
      setCookie: response.headers.get('set-cookie'),
    };
  };
  const login = async (name = username, password = pass) => {
    const result = await call('/auth/login', {
      method: 'POST',
      body: { username: name, password },
    });
    assert.equal(result.status, 201);
    assert.match(result.setCookie, /HttpOnly/i);
    assert.match(result.setCookie, /SameSite=Strict/i);
    return {
      cookie: result.setCookie.split(';')[0],
      csrf: result.body.csrfToken,
    };
  };
  try {
    const before = await pool.query(
      "SELECT count(*)::int AS count FROM apex.staff WHERE role='SUPER_ADMIN' AND active",
    );
    const hash = await hashPassword(pass);
    const fixture = await pool.query(
      "INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,'Test principal',$2,'SUPER_ADMIN') RETURNING id",
      [username, hash],
    );
    const rootId = fixture.rows[0].id;
    ids.push(rootId);
    assert.equal((await call('/admin/staff')).status, 401);
    assert.equal(
      (
        await call('/auth/login', {
          method: 'POST',
          body: { username, password: 'wrong' },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await call('/auth/login', {
          method: 'POST',
          requestOrigin: 'https://hostile.example',
          body: { username, password: pass },
        })
      ).status,
      403,
    );
    let session = await login();
    const identity = await call('/auth/session', session);
    assert.equal(identity.status, 200);
    assert.equal(identity.body.staff.role, 'SUPER_ADMIN');
    assert.equal(JSON.stringify(identity.body).includes(hash), false);
    assert.equal(identity.body.csrfToken, session.csrf);
    assert.equal(
      (
        await call('/admin/staff/' + rootId, {
          ...session,
          method: 'PATCH',
          body: { displayName: 'Invalid CSRF' },
          csrf: undefined,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/admin/staff/' + rootId, {
          ...session,
          method: 'PATCH',
          body: { displayName: 'Invalid origin' },
          requestOrigin: 'https://hostile.example',
        })
      ).status,
      403,
    );
    if (before.rows[0].count === 0) {
      assert.equal(
        (
          await call('/admin/staff/' + rootId, {
            ...session,
            method: 'PATCH',
            body: { active: false },
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await call('/admin/staff/' + rootId, {
            ...session,
            method: 'PATCH',
            body: { role: 'ADMIN' },
          })
        ).status,
        409,
      );
    }
    const adminName = 'admin_' + suffix;
    names.push(adminName);
    const created = await call('/admin/staff', {
      ...session,
      method: 'POST',
      body: {
        username: adminName,
        displayName: 'Test administrator',
        password: pass,
        role: 'ADMIN',
      },
    });
    assert.equal(created.status, 201);
    ids.push(created.body.id);
    assert.equal('passwordHash' in created.body, false);
    const admin = await login(adminName);
    assert.equal(
      (
        await call('/admin/staff/' + rootId, {
          ...admin,
          method: 'PATCH',
          body: { active: false },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/admin/staff', {
          ...admin,
          method: 'POST',
          body: {
            username: 'escalation_' + suffix,
            displayName: 'Escalation',
            password: pass,
            role: 'SUPER_ADMIN',
          },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/admin/settings', {
          ...admin,
          method: 'PATCH',
          body: { staffCreationEnabled: false },
        })
      ).status,
      403,
    );
    for (const role of ['PROJECT_MANAGER', 'SALES_AGENT']) {
      const name = role.toLowerCase() + '_' + suffix;
      names.push(name);
      const result = await call('/admin/staff', {
        ...session,
        method: 'POST',
        body: {
          username: name,
          displayName: 'Test ' + role,
          password: pass,
          role,
        },
      });
      assert.equal(result.status, 201);
      ids.push(result.body.id);
      const low = await login(name);
      assert.equal((await call('/admin/summary', low)).status, 200);
      assert.equal((await call('/admin/staff', low)).status, 403);
      assert.equal((await call('/admin/settings', low)).status, 403);
      assert.equal(
        (
          await call('/admin/staff', {
            ...low,
            method: 'POST',
            body: {
              username: 'escape_' + suffix,
              displayName: 'Escalation',
              password: pass,
              role: 'ADMIN',
            },
          })
        ).status,
        403,
      );
    }
    const old = session;
    const rotated = await call('/auth/rotate', {
      ...session,
      method: 'POST',
      body: {},
    });
    assert.equal(rotated.status, 201);
    session = {
      cookie: rotated.setCookie.split(';')[0],
      csrf: rotated.body.csrfToken,
    };
    assert.notEqual(session.cookie, old.cookie);
    assert.equal((await call('/auth/session', old)).status, 401);
    assert.equal(
      (
        await call('/admin/staff/' + created.body.id + '/revoke', {
          ...session,
          method: 'POST',
          body: {},
        })
      ).status,
      201,
    );
    assert.equal((await call('/auth/session', admin)).status, 401);
    assert.equal(
      (
        await call('/admin/staff/' + created.body.id, {
          ...session,
          method: 'PATCH',
          body: { active: false },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await call('/auth/login', {
          method: 'POST',
          body: { username: adminName, password: pass },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await call('/admin/staff/' + created.body.id, {
          ...session,
          method: 'PATCH',
          body: { active: true, role: 'SALES_AGENT' },
        })
      ).status,
      200,
    );
    const enabled = await login(adminName);
    assert.equal(
      (await call('/admin/summary', enabled)).body.staff.role,
      'SALES_AGENT',
    );
    await pool.query(
      "UPDATE apex.staff_sessions SET idle_expires_at=now()-interval '1 second' WHERE token_hash=$1",
      [digest(enabled.cookie.split('=')[1])],
    );
    assert.equal((await call('/auth/session', enabled)).status, 401);
    const absolute = await login(adminName);
    await pool.query(
      "UPDATE apex.staff_sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",
      [digest(absolute.cookie.split('=')[1])],
    );
    assert.equal((await call('/auth/session', absolute)).status, 401);
    assert.equal(
      (
        await call('/admin/staff/' + created.body.id, {
          ...session,
          method: 'PATCH',
          body: { active: null },
        })
      ).status,
      400,
    );
    const settings = await call('/admin/settings', session);
    assert.equal(
      (
        await call('/admin/settings', {
          ...session,
          method: 'PATCH',
          body: { staffCreationEnabled: settings.body.staffCreationEnabled },
        })
      ).status,
      200,
    );
    const audit = await call('/admin/audit', session);
    assert.equal(audit.status, 200);
    for (const event of [
      'login.succeeded',
      'staff.created',
      'staff.disabled',
      'staff.role_changed',
      'sessions.revoked',
      'settings.changed',
    ])
      assert.ok(
        audit.body.some((row) => row.actorId === rootId && row.event === event),
      );
    const loggedOut = await call('/auth/logout', {
      ...session,
      method: 'POST',
      body: {},
    });
    assert.equal(loggedOut.status, 201);
    assert.equal((await call('/auth/session', session)).status, 401);
    const failures = await pool.query(
      "SELECT count(*)::int AS count FROM apex.security_audit WHERE event='login.failed' AND metadata->>'accountHash'=$1",
      [digest(username)],
    );
    assert.ok(failures.rows[0].count >= 1);
    const rateName = 'rate_' + suffix;
    names.push(rateName);
    for (let attempt = 0; attempt < 9; attempt++) {
      const limited = await call('/auth/login', {
        method: 'POST',
        body: { username: rateName, password: pass },
      });
      assert.equal(limited.status, attempt < 8 ? 401 : 429);
    }
  } finally {
    await pool.query(
      'DELETE FROM apex.staff_sessions WHERE staff_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query(
      "DELETE FROM apex.security_audit WHERE actor_id=ANY($1::uuid[]) OR subject_id=ANY($1::uuid[]) OR metadata->>'accountHash'=ANY($2::text[])",
      [ids, names.map(digest)],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
