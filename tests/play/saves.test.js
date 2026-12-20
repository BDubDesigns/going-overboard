// The one save (replaces the toy's toy16.test.js, which tested its three saves and the cloud): written to
// localStorage every data.saves.everyS seconds when something changed, and at once when the game is hidden
// or closed; a reload brings the island back; Start over writes a save that loads as a new island.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, data, INTRO_DONE } from './boot.js';

test('one save in localStorage: written, reloaded, started over', () => {
  // a brand new island is saved at once
  const g = boot(undefined);
  const first = g.local();
  assert(
    first && first.day === 1 && first.intro.step === 'wake',
    'a new island is saved straight away',
  );
  assert(g.logs.length === 0 || !g.logs.some((l) => l.name === 'save.discarded'));

  // written every few seconds, only when something changed
  const g2 = boot({ intro: INTRO_DONE, day: 2, t: 100 });
  const ui = g2.ui;
  ui.crabPause = true;
  ui.newsOff = true;
  ui.castOff = true;
  ui.L.addTo(ui.bar, 'wood', 7);
  assert.strictEqual(ui.L.countOf(g2.local().bar, 'wood'), 0, 'not written yet');
  g2.frame(Math.ceil((data.saves.everyS * 1000) / 16) + 2);
  assert.strictEqual(ui.L.countOf(g2.local().bar, 'wood'), 7, 'written within everyS seconds');

  // hidden: written at once
  ui.L.addTo(ui.bar, 'stone', 3);
  Object.defineProperty(g2.w.document, 'visibilityState', { value: 'hidden', configurable: true });
  g2.w.document.dispatchEvent(new g2.w.Event('visibilitychange'));
  assert.strictEqual(ui.L.countOf(g2.local().bar, 'stone'), 3, 'hidden: saved at once');
  ui.L.addTo(ui.bar, 'stone', 1);
  g2.w.dispatchEvent(new g2.w.Event('pagehide'));
  assert.strictEqual(ui.L.countOf(g2.local().bar, 'stone'), 4, 'closed: saved at once');

  // a reload brings it all back
  const saved = g2.local();
  const g3 = boot(saved);
  assert.strictEqual(g3.ui.clock.day, 2);
  assert.strictEqual(g3.ui.L.countOf(g3.ui.bar, 'wood'), 7);
  assert.strictEqual(g3.ui.L.countOf(g3.ui.bar, 'stone'), 4);
  assert.strictEqual(g3.ui.intro.step, 'done');

  // the sound setting is kept
  g3.ui.setSound(false);
  assert.strictEqual(g3.snap().opts.sound, false);
  const g4 = boot(g3.local());
  assert.strictEqual(g4.ui.Sfx.on, false, 'sound stays off after a reload');

  // Start over: a save with only the sound setting, which loads as a new island
  g4.ui.startOver();
  assert.deepStrictEqual(g4.local(), { opts: { sound: false } });
  assert(
    g4.logs.some((l) => l.name === 'game.start_over'),
    'logged',
  );
  const g5 = boot(g4.local());
  assert(
    g5.ui.clock.day === 1 &&
      g5.ui.intro.step === 'wake' &&
      g5.ui.L.countOf(g5.ui.bar, 'wood') === 0,
  );
  assert.strictEqual(g5.ui.Sfx.on, false);

  for (const x of [g, g2, g3, g4, g5]) assert.deepStrictEqual(x.errs, []);
}, 120_000);
