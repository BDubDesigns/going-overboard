import { expect, test, type Page } from '@playwright/test';
import { logs } from '../src/data/logs';

/**
 * The playtest log (qc-kit's logs and debug-menu): the grown-ups' menu opens on a pattern of corner
 * taps (data.logs.gesture; never a button), and Send logs posts the log to /api/logs and shows its
 * code. Tests mock /api/logs: a test never uploads.
 */
async function tapPattern(page: Page): Promise<void> {
  const { width, height } = page.viewportSize() ?? { width: 360, height: 640 };
  for (const corner of logs.gesture.pattern) {
    const x = corner.endsWith('left') ? 12 : width - 12;
    const y = corner.startsWith('top') ? 12 : height - 12;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(120);
  }
}

const menu = (page: Page) => page.getByRole('dialog', { name: 'Debug menu' });

test('the corner pattern opens the menu, and Send logs shows the code', async ({ page }) => {
  const posted: { build: string; events: { type: string }[] }[] = [];
  await page.route('**/api/logs', async (route) => {
    posted.push(route.request().postDataJSON() as (typeof posted)[number]);
    await route.fulfill({ json: { code: 'K7QX', key: 'x' } });
  });
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
  await expect(menu(page)).toBeHidden();
  await tapPattern(page);
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('button', { name: 'Send logs' }).tap();
  await expect(menu(page).getByLabel('Log code')).toHaveText('K7QX');
  expect(posted[0]?.events.map((event) => event.type)).toContain('session.start');
});

test('when Send fails, the menu says why', async ({ page }) => {
  await page.route('**/api/logs', (route) =>
    route.fulfill({ status: 500, json: { error: 'No LOGS KV binding' } }),
  );
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
  await tapPattern(page);
  await menu(page).getByRole('button', { name: 'Send logs' }).tap();
  await expect(menu(page).getByRole('status')).toContainText('the server said 500');
});
