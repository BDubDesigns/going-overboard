import { devices, expect, test } from '@playwright/test';

test.describe("at the phone's own resolution", () => {
  // Every other test draws at 1x (playwright.config.ts) to keep CI's software drawing quick; keep
  // this one drawing what a phone does.
  test.use({ deviceScaleFactor: devices['Pixel 7'].deviceScaleFactor });

  test('loads and draws its first frame with no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
    await expect(page.locator('#app canvas')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
