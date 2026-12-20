import { expect, test, type Page } from '@playwright/test';
import { saves } from '../src/data/saves';
import { tapPattern } from './gesture';

/**
 * The game on a phone: wake up (taps wait a few seconds), get the fire axe and put it on with the
 * tutorial pointer, chop a tree, craft at the workbench, the phone, and a save that survives a
 * reload. Taps go to the real buttons; `window.__ui` (the toy's test hook) only moves you next to a
 * tree or the workbench (walking there by joystick in software 3D is slow on CI) and reads the
 * game's state back.
 */

// These play for a while in game time, which runs slow when software 3D drops frames (CI): the
// wake-and-chop test takes about 30 s there.
test.describe.configure({ timeout: 120_000 });

/** Runs `body` in the page with `u` = window.__ui, and returns its result. */
async function ui<T>(page: Page, body: string): Promise<T> {
  const value: unknown = await page.evaluate(
    `(() => { const u = window.__ui, L = u.L; ${body} })()`,
  );
  return value as T;
}

async function ready(page: Page): Promise<void> {
  await expect(page.locator('body')).toHaveAttribute('data-view', 'ready');
}

/**
 * Stands you on a free tile beside `what` (a JS expression for something with a cell) where the action
 * button picks it (its kind is `want`): the first tile that works.
 */
async function standBeside(page: Page, what: string, want: string): Promise<void> {
  const tiles = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const;
  for (const [dc, dr] of tiles) {
    const stood = await ui<boolean>(
      page,
      `const h = ${what}, g = u.islands[0].g, c = h.cell.c + ${String(dc)}, r = h.cell.r + ${String(dr)};
       if (!L.groundOf(g, c, r) || L.isSolid(g, c, r)) return false;
       // as close to it as you can stand, so it beats anything else nearby
       const p = L.center(g, c, r);
       for (const f of [0.55, 0.7, 0.85, 1]) {
         const x = h.x + (p.x - h.x) * f, z = h.z + (p.z - h.z) * f;
         if (!L.canStand(g, x, z)) continue;
         u.actor.pos.set(x, L.heightAt(g, x, z), z);
         return true;
       }
       return false;`,
    );
    if (!stood) continue;
    await page.waitForTimeout(150);
    if ((await ui<string | null>(page, `return u.target && u.target.kind;`)) === want) return;
  }
  throw new Error(`no tile beside ${what} where the button picks a ${want}`);
}

/** A save past the opening (the phone is yours), with things in the bar. */
const settled = {
  intro: { step: 'done', guide: 'owliver', done: true },
  day: 2,
  t: 120,
  bar: [{ id: 'wood', n: 20 }, { id: 'stone', n: 10 }, null, null, null],
};

test('wake up on the beach, then chop down a tree', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.locator('#hint')).toContainText('Tap to wake up', { timeout: 20_000 });
  await page.touchscreen.tap(200, 450);
  // the guide says hello: tap through the talk (and close the New item card for the fire axe he hands
  // you) till the pointer shows you the Gear button
  await expect(page.locator('#talk')).toBeVisible({ timeout: 20_000 });
  const talkThrough = async (until: string) => {
    for (let i = 0; i < 40; i++) {
      if (
        (await ui<string>(page, `return u.intro.step;`)) === until &&
        !(await ui<boolean>(page, `return !!u.talk;`))
      )
        return;
      if (await page.locator('.icard-ok').isVisible()) await page.locator('.icard-ok').tap();
      // the bubble lets taps through: a tap anywhere on the island moves the talk on
      else await page.touchscreen.tap(120, 300);
      await page.waitForTimeout(300);
    }
  };
  await talkThrough('gear');
  expect(await ui<string>(page, `return u.intro.step;`)).toBe('gear');
  expect(await ui<number>(page, `return L.countOf(u.bar, 'axe');`)).toBe(1);
  await expect(page.locator('.coach-tip')).toHaveText('Tap Gear to put your tools on');
  await page.locator('#gearb').tap();
  await expect(page.locator('.coach-tip')).toContainText('drag it up into the Axe slot');
  // tap the axe in your bar on the Gear page (holding and dragging works too): it goes on
  await page.locator('#gbar .slot').first().tap();
  await expect.poll(() => ui<string | null>(page, `return L.equipped(u.kit, 'axe');`)).toBe('axe');
  await expect(page.locator('.coach')).toBeHidden();
  // he explains tool buttons, then the job starts
  await talkThrough('job');
  expect(await ui<string>(page, `return u.intro.step;`)).toBe('job');

  // the nearest standing tree on the home island
  const tree = `u.trees.filter(t => t.isl === 0 && t.s.state === 'up' && !t.young).sort((a, b) =>
      Math.hypot(a.x - u.actor.pos.x, a.z - u.actor.pos.z) - Math.hypot(b.x - u.actor.pos.x, b.z - u.actor.pos.z))[0]`;
  await ui(page, `window.__tree = ${tree}; return true;`);
  await standBeside(page, 'window.__tree', 'tree');
  const act = page.locator('#act');
  for (let i = 0; i < 40; i++) {
    if (await ui<boolean>(page, `return window.__tree.s.state !== 'up';`)) break;
    await act.tap();
    await page.waitForTimeout(350);
  }
  expect(await ui<string>(page, `return window.__tree.s.state;`)).not.toBe('up');
  // the logs come to you
  await expect
    .poll(() => ui<number>(page, `return L.countOf(u.bar, 'wood');`), { timeout: 20_000 })
    .toBeGreaterThan(0);
});

test('craft a fence at the workbench, check the phone, and the island survives a reload', async ({
  page,
}) => {
  await page.addInitScript(
    ([key, save]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [saves.key, JSON.stringify(settled)] as const,
  );
  await page.goto('/');
  await ready(page);
  expect(await ui<number>(page, `return L.countOf(u.bar, 'wood');`)).toBe(20);

  // craft
  await ui(page, `u.crabPause = true; u.newsOff = true; u.castOff = true; return true;`);
  await standBeside(page, 'u.benches[0]', 'bench');
  await expect(page.locator('#act')).toHaveAttribute('aria-label', 'Craft');
  await page.locator('#act').tap();
  const bench = page.getByRole('dialog', { name: 'Workbench' });
  await expect(bench).toBeVisible();
  await bench.getByRole('tab', { name: 'Outdoor' }).tap();
  await bench.locator('.card[data-id="fence"] button').tap();
  await expect.poll(() => ui<number>(page, `return L.countOf(u.bar, 'fence');`)).toBe(1);
  expect(await ui<number>(page, `return L.countOf(u.bar, 'wood');`)).toBe(18);
  await bench.getByRole('button', { name: 'Close' }).tap();
  await expect(bench).toBeHidden();

  // the phone: five daily tasks
  await page.locator('#phoneb').tap();
  const phone = page.getByRole('dialog', { name: 'Phone' });
  await expect(phone).toBeVisible();
  await phone.locator('#appt').tap();
  await expect(phone.locator('#ptasks > *')).toHaveCount(5);
  await phone.getByRole('button', { name: 'Close phone' }).tap();
  await expect(phone).toBeHidden();

  // a reload keeps the island (closing the page saves at once)
  await page.reload();
  await ready(page);
  expect(await ui<number>(page, `return L.countOf(u.bar, 'fence');`)).toBe(1);
  expect(await ui<number>(page, `return L.countOf(u.bar, 'wood');`)).toBe(18);
  expect(await ui<number>(page, `return u.clock.day;`)).toBe(2);
});

test('a bad save is discarded: a new island, and the log says why', async ({ page }) => {
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, JSON.stringify({ inv: { wood: 62 } }));
      sessionStorage.setItem('seeded', '1');
    }
  }, saves.key);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await ready(page);
  expect(await ui<string>(page, `return u.intro.step;`)).toBe('wake');
  expect(await ui<number>(page, `return L.countOf(u.bar, 'wood');`)).toBe(0);
  expect(errors).toEqual([]);

  // the log says why (sent from the grown-ups' menu; /api/logs is mocked)
  const posted: { events: { type: string; data?: { problems?: string[] } }[] }[] = [];
  await page.route('**/api/logs', async (route) => {
    posted.push(route.request().postDataJSON() as (typeof posted)[number]);
    await route.fulfill({ json: { code: 'K7QX', key: 'x' } });
  });
  await tapPattern(page);
  const menu = page.getByRole('dialog', { name: 'Debug menu' });
  await menu.getByRole('button', { name: 'Send logs' }).tap();
  await expect(menu.getByLabel('Log code')).toHaveText('K7QX');
  const discarded = posted[0]?.events.find((event) => event.type === 'save.discarded');
  expect(discarded?.data?.problems?.join()).toContain('inv');
});
