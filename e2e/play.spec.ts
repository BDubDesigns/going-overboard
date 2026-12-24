import { expect, test, type Page } from '@playwright/test';
import { saves } from '../src/data/saves';
import { openMenu } from './gesture';

/**
 * The game on a phone: wake up (taps wait a few seconds), get the fire axe and put it on with the
 * tutorial pointer, chop a tree, craft at the workbench, the phone, and a save that survives a
 * reload. Taps go to the real buttons; `window.__ui` (the toy's test hook) only moves you next to a
 * tree or the workbench (walking there by joystick in software 3D is slow on CI) and reads the
 * game's state back.
 */

// These play for a while in game time, which runs slow when software 3D drops frames (CI): the
// wake-and-chop test takes 1.5 to 2 minutes there since the island grew (Dec 21), more on an island
// whose random layout puts more trees in view, so it gets three.
test.describe.configure({ timeout: 180_000 });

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
  // on hands and knees you lift your face and pick your look: tap a few, then That's me!
  await expect(page.locator('#looked')).toBeVisible({ timeout: 20_000 });
  // a short picker (tabs, then the tab's choices), so your face shows above it
  const box = await page.locator('#looked').boundingBox();
  const vh = page.viewportSize()?.height ?? 1;
  expect(box && box.height / vh).toBeLessThan(0.4);
  await page.locator('.lp-tab', { hasText: 'Hair' }).tap();
  await page.locator('.lchip[data-k="hair"][data-id="pigtails"]').tap();
  await expect(page.locator('.lchip[data-k="hair"][data-id="pigtails"]')).toHaveClass(/on/);
  await page.locator('.lp-tab', { hasText: 'Eyes' }).tap();
  await page.locator('.lchip[data-k="eyes"][data-id="sparkle"]').tap();
  await expect(page.locator('.lchip[data-k="eyes"][data-id="sparkle"]')).toHaveClass(/on/);
  await page.locator('#lookok').tap();
  await expect(page.locator('#looked')).toBeHidden();
  expect(await ui<string>(page, `return u.look.hair + ' ' + u.look.eyes;`)).toBe(
    'pigtails sparkle',
  );
  // the guide says hello: tap through the talk (and close the New item card for the fire axe he hands
  // you) till the pointer shows you the Gear button
  await expect(page.locator('#talk')).toBeVisible({ timeout: 20_000 });
  // tap until the opening reaches `until` with nobody talking, or (with `step`) until a talk line puts the
  // pointer on that tutorial step
  const talkThrough = async (until: string, step?: string) => {
    for (let i = 0; i < 40; i++) {
      if (step) {
        if (
          await ui<boolean>(
            page,
            `return !!u.coach.on && u.talk && u.talk.points && u.talk.points.some(p => p.line === u.talk.i && p.step === ${JSON.stringify(step)});`,
          )
        )
          return;
      } else if (
        (await ui<string>(page, `return u.intro.step;`)) === until &&
        !(await ui<boolean>(page, `return !!u.talk;`))
      )
        return;
      if (await page.locator('.icard-ok').isVisible()) await page.locator('.icard-ok').tap();
      // the talk moves on only from the bubble (or the action button), not a tap anywhere on the island
      else if (await page.locator('#talk').isVisible())
        await page
          .locator('#talk')
          .tap({ timeout: 3000 })
          .catch(() => page.locator('#act').tap());
      await page.waitForTimeout(300);
    }
  };
  // he talks about the quick bar: the pointer rings the whole bar while he does
  await talkThrough('meet', 'quickBar');
  await expect(page.locator('.coach-tip')).toHaveText(
    'Your quick bar. Everything you carry goes here',
  );
  // then Gear: the pointer moves there on that line, and the ring is round like the button
  await talkThrough('meet', 'gearButton');
  await expect(page.locator('.coach-tip')).toHaveText('Tap Gear to put your tools on');
  const radius = await page
    .locator('.coach-ring')
    .evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  expect(radius).toMatch(/%/);
  // tapping Gear on that line ends the talk and opens the Gear page on the axe in your bar
  await page.locator('#gearb').tap();
  await expect.poll(() => ui<string>(page, `return u.intro.step;`)).toBe('gear');
  expect(await ui<number>(page, `return L.countOf(u.bar, 'axe');`)).toBe(1);
  await expect(page.locator('.coach-tip')).toContainText('Tap your fire axe');
  // the arrow keeps clear of the Gear page's title
  const clear = await page.evaluate(() => {
    const a = document.querySelector<SVGPathElement>('.coach-arrow .line');
    const h = document.querySelector('#gear h2');
    if (!a || !h) return false;
    const t = h.getBoundingClientRect();
    const n = a.getTotalLength();
    for (let k = 0; k <= 40; k++) {
      const p = a.getPointAtLength((n * k) / 40);
      if (p.x > t.left - 4 && p.x < t.right + 4 && p.y > t.top - 4 && p.y < t.bottom + 4)
        return false;
    }
    return true;
  });
  expect(clear).toBe(true);
  // double-tap the axe in your bar (holding and dragging works too): it goes on
  // (the first tap already puts it on, and the page closes a moment later: tap again only if it's still open)
  await page.locator('#gbar .slot').first().tap();
  if (!(await ui<string | null>(page, `return L.equipped(u.kit, 'axe');`)))
    await page.locator('#gbar .slot').first().tap({ timeout: 5000 });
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

test('build mode: tap a tile, then Place puts the lamp there', async ({ page }) => {
  await page.addInitScript(
    ([key, save]) => {
      localStorage.setItem(key, save);
    },
    [
      saves.key,
      JSON.stringify({ ...settled, bar: [{ id: 'lamp', n: 1 }, null, null, null, null] }),
    ] as const,
  );
  await page.goto('/');
  await ready(page);
  await ui(page, `u.crabPause = true; u.newsOff = true; u.castOff = true; return true;`);
  await page.locator('#buildb').tap();
  await expect.poll(() => ui<number>(page, `return u.buildK;`)).toBeGreaterThan(0.9);
  // an open grass tile, two tiles from you, and where it is on the screen
  const spot = await ui<{ c: number; r: number; x: number; y: number } | null>(
    page,
    `const g = u.islands[0].g, A = u.actor, k = L.cellAt(g, A.pos.x, A.pos.z);
     for (const [dc, dr] of [[0, -2], [1, -2], [-1, -2], [2, -1], [-2, -1], [2, 0], [-2, 0]]) {
       const c = k.c + dc, r = k.r + dr;
       if (L.groundOf(g, c, r) !== 'grass' || L.isSolid(g, c, r)) continue;
       const p = L.center(g, c, r), [x, y] = u.screenOf(new A.pos.constructor(p.x, 0.6, p.z));
       return { c, r, x, y };
     }
     return null;`,
  );
  expect(spot).not.toBeNull();
  if (!spot) return;
  await page.touchscreen.tap(spot.x, spot.y);
  await expect
    .poll(() => ui<string>(page, `return u.build.cur.c + ',' + u.build.cur.r;`))
    .toBe(`${String(spot.c)},${String(spot.r)}`);
  await expect(page.locator('#act')).toHaveAttribute('aria-label', 'Place');
  await page.locator('#act').tap();
  await expect
    .poll(() =>
      ui<boolean>(
        page,
        `return u.placed.some(q => q.id === 'lamp' && q.c === ${String(spot.c)} && q.r === ${String(spot.r)});`,
      ),
    )
    .toBe(true);
  await page.locator('#buildb').tap();
  await expect.poll(() => ui<boolean>(page, `return u.build.on;`)).toBe(false);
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
  const menu = page.getByRole('dialog', { name: 'Debug menu' });
  await openMenu(page, menu);
  await menu.getByRole('button', { name: 'Send logs' }).tap();
  await expect(menu.getByLabel('Log code')).toHaveText('K7QX');
  const discarded = posted[0]?.events.find((event) => event.type === 'save.discarded');
  expect(discarded?.data?.problems?.join()).toContain('inv');
});

test('the item gallery opens from ?gallery, with every item drawn', async ({ page }) => {
  await page.goto('/?gallery');
  await ready(page);
  await expect(page.locator('#gallery')).toBeVisible();
  const items = await ui<number>(page, `return Object.keys(L.ITEMS).length;`);
  expect(items).toBeGreaterThan(20);
  await expect(page.locator('#galgrid .galcell')).toHaveCount(items);
  await expect(page.locator('#galgrid .galcell.missing')).toHaveCount(0);
  await expect(page.locator('#galcv')).toBeVisible();
  await expect(page.locator('#galtools b')).toHaveCount(4);
  await page.locator('#galx').tap();
  await expect(page.locator('#gallery')).toBeHidden();
});
