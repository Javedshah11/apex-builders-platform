import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
const apiRequire = createRequire(resolve(process.cwd(), '../api/package.json'));
try {
  loadEnvFile(resolve(process.cwd(), '../api/.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
async function cleanupReference(page: Page) {
  const text = await page.getByRole('status').innerText();
  const id = text.match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/)?.[0];
  if (!id) throw new Error('Missing persisted reference');
  const { Pool } = apiRequire('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const result = await pool.query(
      'DELETE FROM apex.customer_submissions WHERE id=$1 AND email=$2 RETURNING id',
      [id, 'phase2-browser@example.com'],
    );
    expect(result.rowCount).toBe(1);
  } finally {
    await pool.end();
  }
}
import { expect, test, type Page, type TestInfo } from '@playwright/test';

async function capturePage(page: Page, info: TestInfo, filename: string) {
  // Full-page captures do not trigger native lazy-loading below the viewport.
  for (const image of await page.getByRole('main').locator('img').all()) {
    if (await image.isVisible()) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBeGreaterThan(0);
    }
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: info.outputPath(filename), fullPage: true });
}

const projects = [
  ['apex-grand-mall', 'Apex Grand Mall'],
  ['apex-heights-residences', 'Apex Heights Residences'],
  ['apex-signature-villas', 'Apex Signature Villas'],
  ['apex-business-centre', 'Apex Business Centre'],
];

test('home, navigation and responsive layout', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Landmarks.',
  );
  await expect(page.locator('.hero-image')).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('.hero-image')
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await capturePage(page, info, 'homepage.png');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const menu = page.locator('.menu-toggle');
  if (await menu.isVisible()) {
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .getByRole('link', { name: 'Our developments' })
      .click();
  } else {
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Our developments' })
      .click();
  }
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('main').locator('.project-card')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('category filters, direct filtered URLs and card navigation', async ({
  page,
}, info) => {
  await page.goto('/projects');
  await expect(page.locator('.project-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'residential' }).click();
  await expect(page).toHaveURL(/category=residential/);
  await expect(page.locator('.project-card')).toHaveCount(2);
  await expect(page.locator('.project-grid')).toContainText(
    'Apex Signature Villas',
  );
  await page.reload();
  await expect(page.locator('.project-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'commercial' }).click();
  await expect(page.locator('.project-grid')).toContainText('Apex Grand Mall');
  await expect(page.locator('.project-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'All developments' }).click();
  await expect(page.locator('.project-card')).toHaveCount(4);
  await capturePage(page, info, 'projects.png');
  await page
    .getByRole('link', { name: 'Explore Apex Grand Mall', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Apex Grand Mall',
  );
});

test('all project detail routes, gallery, inquiry and not-found', async ({
  page,
}, info) => {
  for (const [slug, name] of projects) {
    const response = await page.goto(`/projects/${slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(page.getByRole('main').locator('progress')).toHaveAttribute(
      'max',
      '100',
    );
    await expect(
      page.getByRole('main').locator('select[name=interest]'),
    ).toHaveValue(name);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await capturePage(page, info, 'project-detail.png');
  await page.getByRole('button', { name: /^Enlarge image 1:/ }).click();
  const gallery = page.getByRole('dialog');
  await expect(gallery).toBeVisible();
  await gallery.getByRole('button', { name: 'Next image' }).click();
  await expect(gallery.getByRole('paragraph')).toContainText('2 / 3');
  await page.keyboard.press('Escape');
  await expect(gallery).not.toBeVisible();
  await page.getByRole('textbox', { name: 'Full name' }).fill('Demo Visitor');
  await page
    .getByRole('textbox', { name: 'Email address' })
    .fill('phase2-browser@example.com');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit inquiry' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your request was stored.',
  );
  await cleanupReference(page);
  await page.goto('/projects/not-a-real-project');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'drawing board',
  );
});

test('category routes, units and persisted visit request', async ({ page }) => {
  await page.goto('/residential');
  await expect(page.getByRole('main').locator('.project-card')).toHaveCount(2);
  await page.goto('/commercial');
  await expect(page.getByRole('main').locator('.project-card')).toHaveCount(2);
  await page.goto('/projects/apex-heights-residences');
  const units = page.locator('#units');
  await expect(units.getByRole('article')).toHaveCount(3);
  await units
    .getByRole('combobox', { name: 'Property type', exact: true })
    .selectOption('2-bedroom apartment');
  await expect(units.getByRole('article')).toHaveCount(1);
  await expect(units).toContainText('Price on request.');
  const form = page.locator('#project-inquiry');
  await form.getByRole('button', { name: 'Request a visit' }).click();
  await form.getByRole('button', { name: 'Submit visit request' }).click();
  await expect(form.getByRole('status')).toHaveCount(0);
  await form.getByRole('textbox', { name: 'Full name' }).fill('Browser test');
  await form
    .getByRole('textbox', { name: 'Email address' })
    .fill('phase2-browser@example.com');
  await form.getByLabel('Preferred visit date').fill('2099-01-01');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Submit visit request' }).click();
  await expect(form.getByRole('status')).toContainText('Request received.');
  await cleanupReference(page);
});
