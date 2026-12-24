import { expect, test, type Page } from '@playwright/test';
import { saves } from '../src/data/saves';

/**
 * Pictures of the moments worth looking at on a phone, saved to e2e-shots/ (CI keeps them for a few days as
 * the `e2e-shots` artifact): the opening as a film, picking your look, the controls back, a castaway's line and
 * the New item card, build mode pulled back, and the item gallery. They check little beyond "it got there"; they
 * are for looking at a change without a phone to hand.
 */
test.describe.configure({ timeout: 180_000 });

async function ui<T>(page: Page, body: string): Promise<T> {
  const value: unknown = await page.evaluate(
    `(() => { const u = window.__ui, L = u.L; ${body} })()`,
  );
  return value as T;
}
// Each picture also goes into the job's log as a small JPEG in base64 lines ("SHOT name i/n data"), so it can be
// read back where the artifact can't be downloaded.
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `e2e-shots/${name}.png` });
  if (!process.env.CI) return;
  const jpg = (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64');
  const parts = jpg.match(/.{1,6000}/g) ?? [];
  parts.forEach((part, i) => {
    console.log(`SHOT ${name} ${String(i + 1)}/${String(parts.length)} ${part}`);
  });
}

test('pictures: the opening, your look, a line, the item card', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
  await expect(page.locator('#hint')).toContainText('Tap to wake up', { timeout: 30_000 });
  await expect(page.locator('body')).toHaveClass(/cine/);
  await shot(page, '01-opening');
  await page.touchscreen.tap(200, 450);
  await page.waitForTimeout(250);
  await shot(page, '02-blink');
  await expect(page.locator('#looked')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, '03-your-look');
  await page.locator('#lookok').tap();
  await expect(page.locator('body')).not.toHaveClass(/(^| )cine( |$)/, { timeout: 60_000 });
  await page.waitForTimeout(2000);
  await shot(page, '04-up-controls-back');
  await expect(page.locator('#talk')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await shot(page, '05-owliver-talks');
  for (let i = 0; i < 30 && !(await page.locator('.icard-ok').isVisible()); i++) {
    if (await page.locator('#talk').isVisible())
      await page
        .locator('#talk')
        .tap({ timeout: 3000 })
        .catch(() => undefined);
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.icard-ok')).toBeVisible();
  await shot(page, '06-item-card');
});

// the close-up on the sand on a few islands (Dec 24: only low things between the camera and you)
for (const seed of [2, 77, 4242])
  test(`pictures: the close-up on island ${String(seed)}`, async ({ page }) => {
    await page.goto(`/?seed=${String(seed)}`);
    await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
    await expect(page.locator('#hint')).toContainText('Tap to wake up', { timeout: 30_000 });
    expect(await ui<number>(page, `return u.homeSeed;`)).toBe(seed);
    await shot(page, `01-opening-seed-${String(seed)}`);
    await page.touchscreen.tap(200, 450);
    await expect(page.locator('#looked')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await shot(page, `03-your-look-seed-${String(seed)}`);
  });

test('pictures: build mode, pulled back over the marker', async ({ page }) => {
  const save = {
    intro: { step: 'done', guide: 'owliver', done: true },
    day: 2,
    t: 120,
    bar: [{ id: 'fence', n: 5 }, { id: 'lamp', n: 1 }, null, null, null],
  };
  await page.addInitScript(
    ([key, s]) => {
      localStorage.setItem(key, s);
    },
    [saves.key, JSON.stringify(save)] as const,
  );
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
  await ui(page, `u.crabPause = true; u.newsOff = true; u.castOff = true; return true;`);
  await page.locator('#buildb').tap();
  await expect.poll(() => ui<number>(page, `return u.buildK;`)).toBeGreaterThan(0.95);
  await shot(page, '07-build-mode');
  await ui(page, `u.buildZoom(0.6); return true;`);
  await page.waitForTimeout(1500);
  await shot(page, '08-build-zoomed-in');
});

test('pictures: the plaza sign in build mode', async ({ page }) => {
  const save = {
    intro: { step: 'done', guide: 'owliver', done: true },
    day: 2,
    t: 120,
    bar: [{ id: 'plazaSign', n: 1 }, null, null, null, null],
    plaza: { step: 'asked', c: -1, r: -1 },
    uni: { met: true, name: 'Clover' },
  };
  await page.addInitScript(
    ([key, s]) => {
      localStorage.setItem(key, s);
    },
    [saves.key, JSON.stringify(save)] as const,
  );
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
  await ui(page, `u.crabPause = true; u.newsOff = true; u.castOff = true; return true;`);
  await page.locator('#buildb').tap();
  await expect.poll(() => ui<number>(page, `return u.buildK;`)).toBeGreaterThan(0.95);
  await page.waitForTimeout(800);
  await shot(page, '09-plaza-sign');
});

test('pictures: the item gallery', async ({ page }) => {
  await page.goto('/?gallery');
  await expect(page.locator('#gallery')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, '10-gallery');
  await page.locator('#galtools').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await shot(page, '11-gallery-tools');
});
