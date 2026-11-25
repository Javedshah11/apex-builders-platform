import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { unlink } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
const apiRequire = createRequire(resolve(process.cwd(), '../api/package.json'));
try {
  loadEnvFile(resolve(process.cwd(), '../api/.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const { Pool } = apiRequire('pg'),
  { hash } = apiRequire('bcryptjs'),
  sharp = apiRequire('sharp');
test('manage a development, building, unit, document and progress; publish and archive', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const suffix = randomUUID().replaceAll('-', ''),
    username = 'property_browser_' + suffix,
    slug = 'browser-property-' + suffix,
    password = randomUUID() + ' browser passphrase!';
  const fixture = (
    await pool.query(
      "INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,'Property browser administrator',$2,'SUPER_ADMIN') RETURNING id",
      [username, await hash(password, 12)],
    )
  ).rows[0];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto('/admin/login');
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await page
      .getByRole('link', { name: 'Developments & inventory', exact: true })
      .click();
    await page.getByText('Create development', { exact: true }).click();
    const create = page.locator('form').filter({
      has: page.getByRole('button', {
        name: 'Create draft project',
        exact: true,
      }),
    });
    await create
      .getByLabel('Project name', { exact: true })
      .fill('Browser Development ' + info.project.name);
    await create.getByLabel('Public URL slug').fill(slug);
    await create
      .getByLabel('Public description')
      .fill(
        'A fictional development created through the administration interface.',
      );
    await create.getByRole('button', { name: 'Create draft project' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Browser Development ' + info.project.name,
    );
    const adminURL = page.url();
    const section = page.getByRole('navigation', { name: 'Project sections' });
    await section
      .getByRole('button', { name: 'Buildings', exact: true })
      .click();
    await page.getByLabel('Building name', { exact: true }).fill('Tower A');
    await page.getByLabel('Building identifier', { exact: true }).fill('A');
    await page.getByLabel('Tower / block designation').fill('Block A');
    await page
      .getByLabel('Building description')
      .fill('Demonstration building');
    await page.getByLabel('Public building', { exact: true }).check();
    await page
      .getByRole('button', { name: 'Save record', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'Tower A', exact: true }),
    ).toBeVisible();
    await section.getByRole('button', { name: 'Units', exact: true }).click();
    await page.getByLabel('Unit identifier', { exact: true }).fill('DEMO-101');
    await page.getByLabel('Unit description').fill('Sample apartment');
    await page.getByLabel('Unit amenities').fill('Sample balcony');
    await page
      .getByLabel('Specifications', { exact: true })
      .fill('Illustrative specification');
    await page.getByLabel('Visible on public inventory').check();
    await page
      .getByRole('button', { name: 'Save record', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'DEMO-101', exact: true }),
    ).toBeVisible();
    await section.getByRole('button', { name: 'Media', exact: true }).click();
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#c7a46a' },
    })
      .png()
      .toBuffer();
    await page.locator('input[type=file]').setInputFiles({
      name: 'sample-plan.png',
      mimeType: 'image/png',
      buffer: png,
    });
    const upload = page.locator('form').filter({
      has: page.getByRole('button', { name: 'Upload file', exact: true }),
    });
    await upload
      .getByLabel('Accessible alt text')
      .fill('Illustrative floor plan');
    await upload
      .getByLabel('Ownership / license / source record')
      .fill('Created for browser verification');
    await upload
      .getByRole('combobox', { name: 'Media purpose' })
      .selectOption('floor-plan');
    await upload.getByLabel('Public when project is published').check();
    await upload
      .getByRole('button', { name: 'Upload file', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'sample-plan.png', exact: true }),
    ).toBeVisible();
    await section
      .getByRole('button', { name: 'Documents', exact: true })
      .click();
    await page
      .getByLabel('Document / floor plan name')
      .fill('Sample floor plan');
    await page
      .getByRole('combobox', { name: 'Uploaded floor plan or brochure' })
      .selectOption({ label: 'sample-plan.png' });
    await page.getByLabel('Public document link').check();
    await page
      .getByRole('button', { name: 'Save record', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'Sample floor plan', exact: true }),
    ).toBeVisible();
    await section
      .getByRole('button', { name: 'Progress', exact: true })
      .click();
    await page.getByLabel('Milestone title').fill('Foundation review');
    await page
      .getByLabel('Progress description')
      .fill('A dated demonstration milestone');
    await page.getByLabel('Update date').fill('2026-01-01');
    await page.getByLabel('Reported progress percentage').fill('25');
    await page.getByLabel('Public progress update').check();
    await page
      .getByRole('button', { name: 'Save record', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'Foundation review', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'View history', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Progress revision history' }),
    ).toBeVisible();
    // Warm a missing detail cache before publication, then verify immediate invalidation.
    expect(
      (await page.request.get('/api/public/projects/' + slug)).status(),
    ).toBe(404);
    expect(
      await (await page.request.get('/projects/' + slug)).text(),
    ).toContain('on the drawing board.');
    await section
      .getByRole('button', { name: 'Overview', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Publish project', exact: true })
      .click();
    await expect(
      page.getByRole('link', { name: 'View public project' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath('property-workspace.png'),
      fullPage: true,
    });
    await page.goto('/projects/' + slug);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Browser Development ' + info.project.name,
    );
    await expect(
      page.getByRole('link', { name: 'Sample floor plan — Download document' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Foundation review' }),
    ).toBeVisible();
    await expect(
      page.getByText('Reported progress: 25%', { exact: true }),
    ).toBeVisible();
    await page.goto(adminURL);
    await page
      .getByRole('button', { name: 'Archive project', exact: true })
      .click();
    await expect(page.locator('.property-badge')).toHaveText('archived');
    expect(
      (await page.request.get('/api/public/projects/' + slug)).status(),
    ).toBe(404);
    await page.goto('/projects/' + slug);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'on the drawing board.',
    );
    expect(errors).toEqual([]);
  } finally {
    const ids = (
      await pool.query('SELECT id FROM apex.developments WHERE slug=$1', [slug])
    ).rows.map((row: { id: string }) => row.id);
    const files = (
      await pool.query(
        'SELECT storage_key FROM apex.media_assets WHERE project_id=ANY($1::uuid[])',
        [ids],
      )
    ).rows;
    await pool.query(
      'DELETE FROM apex.progress_history WHERE progress_id IN (SELECT id FROM apex.construction_updates WHERE project_id=ANY($1::uuid[]))',
      [ids],
    );
    for (const table of [
      'construction_updates',
      'property_units',
      'floor_plans',
      'project_media',
      'media_assets',
      'project_amenities',
      'buildings',
      'project_assignments',
    ])
      await pool.query(
        `DELETE FROM apex.${table} WHERE project_id=ANY($1::uuid[])`,
        [ids],
      );
    await pool.query('DELETE FROM apex.developments WHERE id=ANY($1::uuid[])', [
      ids,
    ]);
    await pool.query('DELETE FROM apex.staff_sessions WHERE staff_id=$1', [
      fixture.id,
    ]);
    await pool.query(
      'DELETE FROM apex.security_audit WHERE actor_id=$1 OR subject_id=$1',
      [fixture.id],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=$1', [fixture.id]);
    await pool.end();
    for (const file of files) {
      expect(file.storage_key).toMatch(/^[a-f0-9-]{36}\.webp$/);
      await unlink(
        resolve(process.cwd(), '../../.local/media', file.storage_key),
      ).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  }
});
