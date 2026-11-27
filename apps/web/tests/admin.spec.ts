import { randomUUID, createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
import { expect, test } from '@playwright/test';

const apiRequire = createRequire(resolve(process.cwd(), '../api/package.json'));
try {
  loadEnvFile(resolve(process.cwd(), '../api/.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const { Pool } = apiRequire('pg');
const { hash } = apiRequire('bcryptjs');

test('staff login, directory, rotation, logout and restricted navigation', async ({
  page,
  context,
}, info) => {
  test.setTimeout(120_000);
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const suffix = randomUUID().replaceAll('-', '');
  const username = 'browser_' + suffix;
  const limitedName = 'limited_' + suffix;
  const password = randomUUID() + '! browser passphrase';
  const names = [username, limitedName];
  const ids: string[] = [];
  try {
    const fixture = await pool.query(
      "INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,'Browser administrator',$2,'SUPER_ADMIN') RETURNING id",
      [username, await hash(password, 12)],
    );
    ids.push(fixture.rows[0].id);
    await page.goto('/admin/staff');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.screenshot({
      path: info.outputPath('admin-login.png'),
      fullPage: true,
    });
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page
      .getByLabel('Password', { exact: true })
      .fill('incorrect passphrase');
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await expect(page.locator('.admin-form').getByRole('alert')).toContainText(
      'Invalid username or password',
    );
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Browser administrator',
    );
    const sessionCookie = (await context.cookies()).find(
      (cookie) => cookie.name === 'apex_staff',
    );
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe('Strict');
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('admin-workspace.png'),
      fullPage: true,
    });
    await page
      .getByRole('button', { name: 'Rotate session', exact: true })
      .click();
    await expect(page.getByRole('status')).toContainText('Session rotated');
    const rotated = (await context.cookies()).find(
      (cookie) => cookie.name === 'apex_staff',
    );
    expect(rotated?.value).not.toBe(sessionCookie?.value);
    await page
      .getByRole('link', { name: 'Staff directory', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Staff management.',
    );
    const form = page.locator('form').filter({
      has: page.getByRole('button', {
        name: 'Create staff account',
        exact: true,
      }),
    });
    await form.getByLabel('Username', { exact: true }).fill(limitedName);
    await form
      .getByLabel('Display name', { exact: true })
      .fill('Browser sales agent');
    await form.getByLabel('Initial password').fill(password);
    await form
      .getByRole('combobox', { name: 'Role', exact: true })
      .selectOption('SALES_AGENT');
    await form
      .getByRole('button', { name: 'Create staff account', exact: true })
      .click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(
      'Staff records updated',
    );
    await expect(
      page.getByRole('cell', { name: new RegExp(limitedName) }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('admin-staff.png'),
      fullPage: true,
    });
    await page
      .getByRole('link', { name: 'Security & activity', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Security settings.',
    );
    await expect(
      page.getByRole('cell', { name: 'staff.created', exact: true }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel('Username', { exact: true }).fill(limitedName);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Browser sales agent',
    );
    await expect(
      page.getByRole('link', { name: 'Staff directory', exact: true }),
    ).toHaveCount(0);
    await page.goto('/admin/staff');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Access restricted.',
    );
    const denied = await page.request.get('/api/staff/admin/staff');
    expect(denied.status()).toBe(403);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(browserErrors).toEqual([]);
  } finally {
    const found = await pool.query(
      'SELECT id FROM apex.staff WHERE username=ANY($1::text[])',
      [names],
    );
    ids.push(...found.rows.map((row: { id: string }) => row.id));
    await pool.query(
      'DELETE FROM apex.staff_sessions WHERE staff_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query(
      "DELETE FROM apex.security_audit WHERE actor_id=ANY($1::uuid[]) OR subject_id=ANY($1::uuid[]) OR metadata->>'accountHash'=ANY($2::text[])",
      [
        ids,
        names.map((name) => createHash('sha256').update(name).digest('hex')),
      ],
    );
    await pool.query(
      'DELETE FROM apex.crm_notifications WHERE recipient_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
