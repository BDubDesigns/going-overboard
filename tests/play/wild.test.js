// The home island's trees, rocks and flowers come from its seed (Dec 21, the plaza slice): a brand new island
// gets a new seed, the save keeps it, and an island saved before seeds keeps the first layout, with anything
// you built winning over a tree the new layout puts on the same tile.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, INTRO_DONE } from './boot.js';

const layout = ui => ui.trees.filter(t => t.isl === 0 && t.wild).map(t => t.cell.c + ',' + t.cell.r).sort().join(' ');

test('the home island: laid out from its seed, kept in the save', () => {
  const a = boot(undefined, { seed: 77 });
  assert.strictEqual(a.ui.homeSeed, 77, 'a brand new island gets a new seed');
  assert.strictEqual(a.snap().seed, 77, 'and saves it');
  const again = boot(a.snap());
  assert.strictEqual(again.ui.homeSeed, 77);
  assert.strictEqual(layout(again.ui), layout(a.ui), 'loading it back gives the same trees');
  const b = boot(undefined, { seed: 78 });
  assert.notStrictEqual(layout(b.ui), layout(a.ui), 'another seed, another island');
  // an island saved before seeds: the first layout, and your things win over its trees
  const first = boot(undefined);
  const t = first.ui.trees.find(q => q.isl === 0 && q.wild);
  const old = boot({ intro: INTRO_DONE, day: 2, t: 100, placed: [{ id: 'fence', isl: 0, c: t.cell.c, r: t.cell.r }] });
  assert.strictEqual(old.ui.homeSeed, first.ui.L.HOME_SEED, 'an older save keeps the first layout');
  assert(!old.ui.trees.some(q => q.isl === 0 && q.cell.c === t.cell.c && q.cell.r === t.cell.r), 'the tree under your fence is gone');
  assert(old.ui.placed.some(q => q.id === 'fence' && q.c === t.cell.c && q.r === t.cell.r), 'and the fence is there');
  const errs = [a, again, b, first, old].flatMap(g => g.errs);
  assert.strictEqual(errs.length, 0, 'no errors: ' + errs.join(' | '));
});
