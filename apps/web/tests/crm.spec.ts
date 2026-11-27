import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { businessDate, businessLocal } from '../src/lib/crm-time';
const apiRequire = createRequire(resolve(process.cwd(), '../api/package.json'));
try {
  loadEnvFile(resolve(process.cwd(), '../api/.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const { Pool } = apiRequire('pg'),
  { hash } = apiRequire('bcryptjs');
async function confirm(page: Page) {
  await page
    .getByRole('dialog', { name: 'Review this change' })
    .getByRole('button', { name: 'Confirm change', exact: true })
    .click();
}
async function login(page: Page, username: string, password: string) {
  await page.goto('/admin/login');
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Welcome,',
  );
}
test('CRM inquiry, assignment, pipeline, follow-ups, calendar, reports and agent privacy', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL }),
    suffix = randomUUID().replaceAll('-', ''),
    password = randomUUID() + ' CRM browser passphrase';
  const email = 'crm-browser-' + suffix + '@example.com',
    customer = 'CRM visitor ' + suffix.slice(0, 8),
    ids: string[] = [],
    leads: string[] = [];
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    const members: Record<
      string,
      { id: string; username: string; name: string }
    > = {};
    for (const [key, role] of [
      ['admin', 'ADMIN'],
      ['a', 'SALES_AGENT'],
      ['b', 'SALES_AGENT'],
    ]) {
      const username = 'crm_browser_' + key + '_' + suffix,
        name = 'CRM ' + key + ' ' + suffix.slice(0, 8);
      const row = (
        await pool.query(
          'INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',
          [username, name, await hash(password, 12), role],
        )
      ).rows[0];
      ids.push(row.id);
      members[key] = { id: row.id, username, name };
    }
    const response = await page.request.post('/api/public/inquiries', {
      headers: { origin: 'http://127.0.0.1:3100' },
      data: {
        requestKey: randomUUID(),
        name: customer,
        email,
        phone: '+92 300 1234567',
        interest: 'CRM inquiry fixture',
        message: 'Original customer inquiry',
        projectSlug: 'apex-grand-mall',
        consent: true,
        website: '',
      },
    });
    expect(response.status()).toBe(201);
    const received = await response.json();
    leads.push(received.reference);
    await page.goto('/admin/crm');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await login(page, members.admin.username, password);
    await page
      .getByRole('link', { name: 'Sales & customer service', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Customer relationships.',
    );
    const nav = page.getByRole('navigation', { name: 'CRM sections' });
    await nav
      .getByRole('link', { name: 'Leads & pipeline', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Leads & sales pipeline.',
    );
    await page
      .getByRole('textbox', { name: 'Search contacts', exact: true })
      .fill(email);
    await page
      .getByRole('button', { name: 'Apply filters', exact: true })
      .click();
    await page.getByRole('link', { name: customer, exact: true }).click();
    await expect(page.locator('.crm-detail-heading h2')).toHaveText(customer);
    await page
      .getByRole('combobox', { name: 'Lead owner', exact: true })
      .selectOption(members.a.id);
    await page
      .getByRole('button', { name: 'Assign lead', exact: true })
      .click();
    await confirm(page);
    await expect(
      page.getByText(new RegExp('Assigned to ' + members.a.name)),
    ).toBeVisible();
    await page
      .getByRole('combobox', { name: 'New lead stage', exact: true })
      .selectOption('CONTACTED');
    await page
      .getByRole('button', { name: 'Update lead stage', exact: true })
      .click();
    await confirm(page);
    await expect(
      page.locator('.crm-detail-heading .property-badge'),
    ).toHaveText('CONTACTED');
    await page
      .getByRole('combobox', { name: 'Interaction type', exact: true })
      .selectOption('call');
    await page
      .getByLabel('Internal interaction note', { exact: true })
      .fill('Manually recorded CRM browser call');
    await page
      .getByRole('button', { name: 'Record interaction', exact: true })
      .click();
    await expect(
      page.getByText('Manually recorded CRM browser call', { exact: true }),
    ).toBeVisible();
    const options = await (
        await page.request.get('/api/staff/admin/crm/options')
      ).json(),
      tz = options.settings.time_zone;
    const due = new Date(Date.now() + 3 * 86400000).toISOString();
    await page
      .getByLabel('Follow-up title', { exact: true })
      .fill('Browser follow-up');
    await page
      .getByLabel('Follow-up due — ' + tz, { exact: true })
      .fill(businessLocal(due, tz));
    await page
      .getByRole('button', { name: 'Schedule follow-up', exact: true })
      .click();
    const task = page.locator('.crm-task').filter({
      has: page.getByRole('heading', {
        name: 'Browser follow-up',
        exact: true,
      }),
    });
    await expect(task).toContainText('OPEN');
    await task.locator('summary').click();
    await task
      .getByLabel('New follow-up due — ' + tz, { exact: true })
      .fill(
        businessLocal(new Date(Date.now() + 4 * 86400000).toISOString(), tz),
      );
    await task
      .getByRole('button', { name: 'Reschedule follow-up', exact: true })
      .click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Follow-up rescheduled.' }),
    ).toBeVisible();
    await task
      .getByRole('button', { name: 'Complete follow-up', exact: true })
      .click();
    await confirm(page);
    await expect(task).toContainText('COMPLETED');
    await page
      .getByLabel('Visit request note', { exact: true })
      .fill('Browser visit request');
    await page
      .getByRole('button', { name: 'Request a site visit', exact: true })
      .click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Visit requested; it is not confirmed.' }),
    ).toBeVisible();
    await nav
      .getByRole('link', { name: 'Leads & pipeline', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Leads & sales pipeline.',
    );
    await page
      .getByRole('textbox', { name: 'Search contacts', exact: true })
      .fill(email);
    await page
      .getByRole('button', { name: 'Apply filters', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Sales pipeline board', exact: true })
      .click();
    await expect(
      page
        .getByRole('region', { name: 'Sales pipeline board' })
        .getByRole('link', { name: customer, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('crm-pipeline.png'),
      fullPage: true,
    });
    await nav.getByRole('link', { name: 'Appointments', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Appointments & site visits.',
    );
    await page
      .getByRole('textbox', { name: 'Search contacts', exact: true })
      .fill(email);
    await page
      .getByRole('button', { name: 'Apply filters', exact: true })
      .click();
    const row = page
      .getByRole('row')
      .filter({ has: page.getByRole('cell').filter({ hasText: customer }) });
    await expect(row).toContainText('REQUESTED');
    await row
      .getByRole('button', { name: 'Review visit', exact: true })
      .click();
    const selected = page.locator('[aria-label="Selected appointment"]');
    await selected
      .getByRole('combobox', { name: 'Visit staff member', exact: true })
      .selectOption(members.a.id);
    const start = new Date(Date.now() + 9 * 86400000),
      end = new Date(start.getTime() + 3600000);
    await selected
      .getByLabel('Visit starts — ' + tz, { exact: true })
      .fill(businessLocal(start.toISOString(), tz));
    await selected
      .getByLabel('Visit ends — ' + tz, { exact: true })
      .fill(businessLocal(end.toISOString(), tz));
    await selected
      .getByRole('button', { name: 'Save visit schedule', exact: true })
      .click();
    await confirm(page);
    await expect(row).toContainText('SCHEDULED');
    await row
      .getByRole('button', { name: 'Review visit', exact: true })
      .click();
    await selected
      .getByRole('combobox', { name: 'New appointment state', exact: true })
      .selectOption('CONFIRMED');
    await selected
      .getByRole('button', { name: 'Update appointment state', exact: true })
      .click();
    await confirm(page);
    await expect(row).toContainText('CONFIRMED');
    await page
      .getByRole('button', { name: 'Visit calendar', exact: true })
      .click();
    await page
      .getByLabel('Calendar month', { exact: true })
      .fill(businessDate(start.toISOString(), tz).slice(0, 7));
    await expect(
      page
        .getByRole('region', { name: 'Scheduled visit calendar' })
        .getByRole('button', { name: new RegExp(customer) }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('crm-calendar.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Visit list', exact: true }).click();
    await row
      .getByRole('button', { name: 'Review visit', exact: true })
      .click();
    await selected
      .getByRole('combobox', { name: 'New appointment state', exact: true })
      .selectOption('CANCELLED');
    await selected
      .getByRole('button', { name: 'Update appointment state', exact: true })
      .click();
    await confirm(page);
    await expect(row).toContainText('CANCELLED');
    await nav
      .getByRole('link', { name: 'Reports & configuration', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'CRM reporting.',
    );
    await page
      .getByRole('textbox', { name: 'Search contacts', exact: true })
      .fill(email);
    await page
      .getByRole('button', { name: 'Apply filters', exact: true })
      .click();
    const report = await (
      await page.request.get('/api/staff/admin/crm/reports', {
        headers: { 'x-crm-search': encodeURIComponent(email) },
      })
    ).json();
    await expect(
      page
        .getByRole('main')
        .locator('.crm-metrics article')
        .filter({ has: page.getByText('Total leads', { exact: true }) })
        .locator('strong'),
    ).toHaveText(String(report.totals.total));
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await login(page, members.a.username, password);
    await page.goto('/admin/crm/leads/' + received.reference);
    await expect(page.locator('.crm-detail-heading h2')).toHaveText(customer);
    await expect(
      page.getByRole('link', { name: 'Reports & configuration', exact: true }),
    ).toHaveCount(0);
    await page.goto('/admin/crm/reports');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Access restricted.',
    );
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await login(page, members.b.username, password);
    await page.goto('/admin/crm/leads/' + received.reference);
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Lead not found or access denied' }),
    ).toBeVisible();
    await expect(page.getByText(customer, { exact: true })).toHaveCount(0);
    await expect(page.getByText(email, { exact: true })).toHaveCount(0);
    expect(
      (
        await page.request.get(
          '/api/staff/admin/crm/leads/' + received.reference,
        )
      ).status(),
    ).toBe(404);
    expect(
      requests.every(
        (url) =>
          !url.includes(email) && !url.includes(encodeURIComponent(email)),
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await pool.query(
      'DELETE FROM apex.customer_submissions WHERE id=ANY($1::uuid[])',
      [leads],
    );
    await pool.query(
      'DELETE FROM apex.crm_notifications WHERE recipient_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query(
      'DELETE FROM apex.staff_sessions WHERE staff_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query(
      'DELETE FROM apex.security_audit WHERE actor_id=ANY($1::uuid[]) OR subject_id=ANY($1::uuid[])',
      [ids],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
