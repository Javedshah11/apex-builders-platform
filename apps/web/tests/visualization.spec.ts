import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { visualFixture, makePdf } from '../../../scripts/visual-fixture.mjs';
test('model mapping proxy bounds preserve authentication and reject oversized requests', async ({
  request,
}) => {
  const path = '/api/staff/admin/projects/' + randomUUID();
  const headers = { origin: 'http://127.0.0.1:3100' };
  const accepted = await request.post(path + '/visualization', {
    headers,
    data: { description: 'x'.repeat(45000) },
  });
  expect(accepted.status()).toBe(401);
  const oversized = await request.post(path + '/visualization', {
    headers,
    data: { description: 'x'.repeat(120001) },
  });
  expect(oversized.status()).toBe(413);
  const ordinary = await request.post(path + '/panoramas', {
    headers,
    data: { description: 'x'.repeat(45000) },
  });
  expect(ordinary.status()).toBe(413);
});
test('explorer: floor and unit selection, lazy 3D, plans, panoramas, inquiry and admin mappings', async ({
  page,
}, info) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(15000);
  const f = await visualFixture('http://127.0.0.1:3100');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto('/projects/' + f.project.slug);
    const explorer = page.locator('#units');
    await explorer.scrollIntoViewIfNeeded();
    await expect(
      explorer.getByRole('button', { name: 'View unit TEST-101' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          performance
            .getEntriesByType('resource')
            .filter((e) => e.name.includes('/api/media/')).length,
      ),
    ).toBe(0);
    await explorer
      .getByRole('combobox', { name: 'Building', exact: true })
      .selectOption(f.building.id);
    await explorer
      .getByRole('combobox', { name: 'Floor', exact: true })
      .selectOption(f.floor.id);
    await expect(
      explorer.getByRole('button', { name: 'View unit TEST-101' }),
    ).toBeVisible();
    await explorer.getByRole('button', { name: 'View unit TEST-101' }).click();
    await expect(
      explorer.getByRole('img', { name: 'Synthetic floor plan' }),
    ).toBeVisible();
    await explorer
      .getByRole('button', { name: 'Zoom in plan', exact: true })
      .click();
    await explorer
      .getByRole('button', { name: 'Reset plan', exact: true })
      .click();
    const plan = explorer.getByRole('region', {
      name: 'Floor plan, scroll to pan',
    });
    await plan.focus();
    await page.keyboard.press('ArrowDown');
    const viewerStarted = Date.now();
    await explorer.getByRole('button', { name: 'Explore in 3D' }).click();
    await expect(
      explorer.getByText('Interactive view ready.', { exact: true }),
    ).toBeVisible({ timeout: 30000 });
    const viewerReadyMs = Date.now() - viewerStarted;
    await expect(explorer.locator('canvas')).toBeVisible();
    await explorer
      .getByRole('button', { name: 'Look right', exact: true })
      .click();
    await explorer
      .getByRole('button', { name: 'Zoom in', exact: true })
      .click();
    await explorer
      .getByRole('button', { name: 'Reset camera', exact: true })
      .click();
    const canvas = explorer.locator('canvas'),
      box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width * 0.6,
        box.y + box.height * 0.55,
        { steps: 5 },
      );
      await page.mouse.up();
      if (info.project.name !== 'desktop')
        await page.touchscreen.tap(
          box.x + box.width * 0.4,
          box.y + box.height * 0.5,
        );
    }
    await explorer.screenshot({
      path: info.outputPath('building-explorer.png'),
    });
    await explorer.getByRole('button', { name: '360° tour' }).click();
    await expect(
      explorer.getByText('Interactive view ready.', { exact: true }),
    ).toBeVisible();
    await explorer
      .getByRole('combobox', { name: 'Tour scene' })
      .selectOption({ label: 'Diagnostic panorama B' });
    await expect(
      explorer.getByRole('heading', { name: 'Diagnostic panorama B' }),
    ).toBeVisible();
    await expect(
      explorer.getByText('Interactive view ready.', { exact: true }),
    ).toBeVisible();
    await explorer
      .getByRole('button', { name: 'Look left', exact: true })
      .click();
    await explorer.screenshot({ path: info.outputPath('panorama-viewer.png') });
    const resources = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((e) => e.name.includes('/api/media/'))
        .map((e) => ({
          url: e.name.split('/').pop(),
          durationMs: e.duration,
          transferBytes: (e as PerformanceResourceTiming).transferSize,
          decodedBytes: (e as PerformanceResourceTiming).decodedBodySize,
        })),
    );
    await writeFile(
      info.outputPath('performance.json'),
      JSON.stringify(
        {
          viewport: info.project.name,
          initialMediaRequests: 0,
          viewerReadyMs,
          resources,
        },
        null,
        2,
      ),
    );

    await explorer.getByRole('button', { name: '2D selection' }).click();
    await f.pool.query(
      "UPDATE apex.property_units SET status='Reserved' WHERE id=$1",
      [f.unit.id],
    );
    await explorer
      .getByRole('button', { name: 'Refresh availability' })
      .click();
    await expect(explorer.locator('.visual-status')).toHaveText('Reserved');
    await explorer.getByRole('button', { name: 'View unit TEST-101' }).click();
    await explorer
      .getByRole('button', { name: 'Request unit information' })
      .click();
    const inquiry = explorer.locator('form');
    await inquiry.getByLabel('Full name').fill('Visualization browser fixture');
    await inquiry
      .getByLabel('Email address')
      .fill('visual-browser@example.com');
    await inquiry.getByRole('checkbox').check();
    await inquiry.getByRole('button', { name: 'Submit inquiry' }).click();
    await expect(inquiry.getByRole('status')).toContainText('Reference');
    expect(
      (
        await f.pool.query(
          'SELECT unit_id FROM apex.customer_submissions WHERE project_id=$1',
          [f.project.id],
        )
      ).rows[0].unit_id,
    ).toBe(f.unit.id);
    const pdfAsset = await f.upload(makePdf(), 'application/pdf', 'floor-plan');
    await f.pool.query(
      'UPDATE apex.floor_plans SET asset_id=$2,url=$3 WHERE id=$1',
      [f.plan.id, pdfAsset, '/api/media/' + pdfAsset],
    );
    await explorer
      .getByRole('button', { name: 'Refresh availability' })
      .click();
    await expect(
      explorer.locator('iframe[title="Synthetic floor plan PDF"]'),
    ).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      explorer
        .getByRole('link', { name: 'Download floor plan', exact: true })
        .click(),
    ]);
    expect(download.suggestedFilename()).toContain('.pdf');
    await explorer
      .locator('.plan-viewer')
      .screenshot({ path: info.outputPath('pdf-plan.png') });
    await page.goto('/admin/login');
    await page.getByLabel('Username', { exact: true }).fill(f.username);
    await page.getByLabel('Password', { exact: true }).fill(f.password);
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await page.waitForURL('**/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/admin/projects/' + f.project.id);
    await page
      .getByRole('navigation', { name: 'Project sections' })
      .getByRole('button', { name: 'Visualization', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Architectural model & publication' }),
    ).toBeVisible();
    await page
      .getByLabel('Model description and accuracy disclosure')
      .fill('Synthetic diagnostic geometry; not an architectural model.');
    await page
      .getByRole('button', { name: 'Save visualization', exact: true })
      .click();
    await expect(
      page.getByText('Visualization changes saved.', { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath('visualization-admin.png'),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await f.cleanup();
  }
});
test('WebGL unavailable: accessible building, floor and unit browsing remains functional', async ({
  page,
}) => {
  const f = await visualFixture('http://127.0.0.1:3100');
  try {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type.includes('webgl')) return null;
        return Reflect.apply(original, this, [type, ...args]);
      } as typeof original;
    });
    await page.goto('/projects/' + f.project.slug);
    const explorer = page.locator('#units');
    await explorer.scrollIntoViewIfNeeded();
    await explorer.getByRole('button', { name: 'Explore in 3D' }).click();
    await expect(
      explorer.getByText(/interactive view is unavailable on this device/),
    ).toBeVisible({ timeout: 30000 });
    await explorer
      .getByRole('combobox', { name: 'Building', exact: true })
      .selectOption(f.building.id);
    await explorer
      .getByRole('combobox', { name: 'Floor', exact: true })
      .selectOption(f.floor.id);
    const button = explorer.getByRole('button', { name: 'View unit TEST-101' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(
      explorer.getByRole('heading', { name: 'TEST-101 — Apartment' }),
    ).toBeVisible();
  } finally {
    await f.cleanup();
  }
});
test('model picking resolves an off-page unit and refreshes its authoritative availability', async ({
  page,
}) => {
  const f = await visualFixture('http://127.0.0.1:3100');
  try {
    await f.pool.query(
      "INSERT INTO apex.property_units(project_id,building_id,floor,identifier,type,area,measurement,status,visible) SELECT $1,$2,1,'A-'||lpad(i::text,3,'0'),'Apartment',700,'sq ft','Available',true FROM generate_series(1,21) i",
      [f.project.id, f.building.id],
    );
    await page.goto('/projects/' + f.project.slug);
    const explorer = page.locator('#units');
    await explorer.scrollIntoViewIfNeeded();
    await expect(explorer.getByRole('article')).toHaveCount(20);
    await expect(
      explorer.getByRole('button', { name: 'View unit TEST-101' }),
    ).toHaveCount(0);
    await explorer.getByRole('button', { name: 'Explore in 3D' }).click();
    await expect(
      explorer.getByText('Interactive view ready.', { exact: true }),
    ).toBeVisible({ timeout: 30000 });
    await explorer.locator('canvas').click();
    await expect(
      explorer.getByRole('heading', { name: 'TEST-101 — Apartment' }),
    ).toBeVisible();
    await f.pool.query(
      "UPDATE apex.property_units SET status='Reserved' WHERE id=$1",
      [f.unit.id],
    );
    await explorer
      .getByRole('button', { name: 'Refresh availability' })
      .click();
    await expect(explorer.locator('.selected-unit')).toContainText('Reserved');
    await explorer.getByRole('button', { name: 'Show all units' }).click();
    await expect(explorer.getByRole('article')).toHaveCount(20);
    await explorer.locator('canvas').click();
    await expect(
      explorer.getByRole('heading', { name: 'TEST-101 — Apartment' }),
    ).toBeVisible();
    await explorer.getByRole('button', { name: 'Close unit details' }).click();
    await explorer
      .getByRole('button', { name: 'Refresh availability' })
      .click();
    await expect(explorer.getByRole('article')).toHaveCount(20);
    await expect(
      explorer.getByRole('heading', { name: 'TEST-101 — Apartment' }),
    ).toHaveCount(0);
  } finally {
    await f.cleanup();
  }
});
