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

test('where you wash up: open ground round you on every new island', () => {
  for (const seed of [1, 2, 3, 77, 4242]) {
    const g = boot(undefined, { seed });
    const { ui } = g, L = ui.L, H = ui.islands[0].g, me = L.cellAt(H, ui.actor.pos.x, ui.actor.pos.z);
    assert.strictEqual(JSON.stringify(me), JSON.stringify(L.wakeSpot(H, ui.islands[0].onFoot)), 'you wash up on the wake spot');
    const near = [...ui.trees.filter(t => t.isl === 0).map(t => t.cell), ...ui.rocks.filter(r => r.isl === 0 && r.cell).map(r => r.cell)].filter(k => L.inWakeZone(me, k));
    assert.strictEqual(near.length, 0, 'seed ' + seed + ': no tree or rock near you (' + JSON.stringify(near) + ')');
    assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
  }
});

// Brandon, Dec 21: a tree between the camera and you (or Owliver) blocked the opening. Through the close-up,
// the get-up and Owliver's hello, nothing stands between the camera and either of you.
test('the opening: the camera always sees you and Owliver', () => {
  for (const seed of [1, 2, 3, 77, 4242, 9001]) {
    const g = boot(undefined, { seed });
    const { ui, frame, w } = g, V = () => new w.THREE.Vector3();
    // a tree's crown or a rock as a ball; does the line from the camera to a point pass through it?
    const balls = () => [
      ...ui.trees.filter(t => t.isl === 0 && t.pivot.visible).map(t => { const p = V(); t.crown.getWorldPosition(p); const s = t.crown.scale.x; p.y += 0.6 * s; return { p, r: 1.25 * s, what: 'tree ' + t.cell.c + ',' + t.cell.r }; }),
      ...ui.rocks.filter(rk => rk.isl === 0 && rk.cell && rk.root.visible).map(rk => { const p = rk.root.position.clone(); p.y += 0.35; return { p, r: 0.75, what: 'rock ' + rk.cell.c + ',' + rk.cell.r }; }),
    ];
    const blocked = (a, b) => balls().find(({ p, r }) => {
      const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
      return a.clone().addScaledVector(ab, t).distanceTo(p) < r;
    });
    const head = n => { const p = V(); n.getWorldPosition(p); return p; };
    const check = when => {
      const cam = ui.camera.position.clone(), me = head(ui.doll.head), b = blocked(cam, me);
      assert(!b, 'seed ' + seed + ', ' + when + ': the camera sees you (' + (b && b.what) + ' in the way)');
      if (ui.gd.on && ui.gd.look && ui.gd.look.root.visible) { const o = ui.gd.pos.clone(); o.y += 1; const b2 = blocked(cam, o); assert(!b2, 'seed ' + seed + ', ' + when + ': the camera sees Owliver (' + (b2 && b2.what) + ')'); }
    };
    frame(30); check('lying there');
    for (let i = 0; i < 400 && ui.intro.step === 'wake'; i++) { if (i === 200) ui.wakeUp(); frame(); if (ui.lookOpen) ui.finishLook(); if (i > 200 && i % 10 === 0) check('getting up'); }
    for (let i = 0; i < 900 && !(ui.talk && ui.talk.i >= 2); i++) { frame(); if (i % 10 === 0) check('Owliver flies in'); if (ui.card.on) ui.card.close(); else if (ui.talk && !ui.talk.wait && i % 30 === 0) ui.nextTalk(); }
    assert(ui.talk, 'seed ' + seed + ': Owliver says hello');
    assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
  }
});
