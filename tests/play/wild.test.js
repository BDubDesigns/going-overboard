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

// Brandon, Dec 21: a tree between the camera and you (or Owliver) blocked the opening. Trees and rocks may stand
// close round the little open patch where you wash up, but through the close-up, the get-up and Owliver's hello
// nothing solid stays between the camera and either of you: a tree in the way goes see-through.
test('the opening: the camera always sees you and Owliver', () => {
  for (const seed of [1, 2, 3, 77, 4242, 9001]) {
    const g = boot(undefined, { seed });
    const { ui, frame, w } = g, V = () => new w.THREE.Vector3();
    // a tree's crown or a rock as a ball; a see-through tree doesn't count
    const balls = () => [
      ...ui.trees.filter(t => t.isl === 0 && t.pivot.visible && (t.alpha === undefined || t.alpha > 0.6)).map(t => { const p = V(); t.crown.getWorldPosition(p); const s = t.crown.scale.x; p.y += 0.6 * s; return { p, r: 1.25 * s, what: 'tree ' + t.cell.c + ',' + t.cell.r }; }),
      ...ui.rocks.filter(rk => rk.isl === 0 && rk.cell && rk.root.visible).map(rk => { const p = rk.root.position.clone(); p.y += 0.35; return { p, r: 0.75, what: 'rock ' + rk.cell.c + ',' + rk.cell.r }; }),
    ];
    const blocked = (a, b) => balls().find(({ p, r }) => {
      const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
      return a.clone().addScaledVector(ab, t).distanceTo(p) < r;
    });
    let run = 0, worst = null; // frames in a row something solid has been in the way (it gets a moment to fade)
    const check = when => {
      const cam = ui.camera.position.clone(), me = V(); ui.doll.head.getWorldPosition(me);
      let b = blocked(cam, me);
      if (!b && ui.gd.on && ui.gd.look && ui.gd.look.root.visible) { const o = ui.gd.pos.clone(); o.y += 1; b = blocked(cam, o); }
      run = b ? run + 1 : 0;
      if (b) worst = when + ': ' + b.what;
      assert(run < 25, 'seed ' + seed + ', ' + worst + ' stays in the way of the camera');
    };
    for (let i = 0; i < 30; i++) { frame(); check('lying there'); }
    for (let i = 0; i < 400 && ui.intro.step === 'wake'; i++) { if (i === 200) ui.wakeUp(); frame(); if (ui.lookOpen) ui.finishLook(); check('getting up'); }
    for (let i = 0; i < 900 && !(ui.talk && ui.talk.i >= 2); i++) { frame(); check('Owliver flies in'); if (ui.card.on) ui.card.close(); else if (ui.talk && !ui.talk.wait && i % 30 === 0) ui.nextTalk(); }
    assert(ui.talk, 'seed ' + seed + ': Owliver says hello');
    assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
  }
}, 60_000); // six whole openings

// Just past where you wash up, toward the camera (Brandon, Dec 24): only low things, stumps, saplings and rocks.
// The close-up stays clear, but a plaza there still has to be cleared: the Shovelboard digs stumps and saplings.
// A stump left alone grows back after a day, a sapling is a tree by the next sunrise, and a reload keeps it all.
test('the low things in front of you: stumps, saplings, rocks; cleared like any other; kept by a reload', () => {
  let seen = { stump: 0, sapling: 0, rock: 0 };
  for (const seed of [1, 2, 3, 77, 4242]) {
    const g = boot(undefined, { seed }), { ui } = g, L = ui.L, H = ui.islands[0].g;
    const me = L.cellAt(H, ui.actor.pos.x, ui.actor.pos.z);
    const front = k => Math.abs(k.c - me.c) <= 1 && k.r - me.r >= 2 && k.r - me.r <= 3;
    const trees = ui.trees.filter(t => t.isl === 0 && front(t.cell)), rocks = ui.rocks.filter(r => r.isl === 0 && r.cell && front(r.cell));
    assert(trees.length + rocks.length >= 3, 'seed ' + seed + ': the strip in front has things in it');
    for (const t of trees) {
      assert(t.s.state === 'down' || t.young, 'seed ' + seed + ': no full-size tree in front of you');
      assert.strictEqual(ui.plazaBlock(t.cell.c, t.cell.r), t.young ? 'sapling' : 'stump', 'it has to be cleared for a plaza');
      if (t.young) seen.sapling++; else seen.stump++;
    }
    for (const r of rocks) { assert.strictEqual(ui.plazaBlock(r.cell.c, r.cell.r), 'rock'); seen.rock++; }
    assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
  }
  assert(seen.stump && seen.sapling && seen.rock, 'stumps, saplings and rocks all turn up: ' + JSON.stringify(seen));

  // a seed with a sapling and a stump in front: dig the sapling, leave the stump, fell a tree, mine a rock, reload
  const seed = [1, 2, 3, 77, 4242, 5, 6, 7, 8, 9].find(s => { const g = boot(undefined, { seed: s }); return g.ui.trees.some(t => t.young) && g.ui.trees.some(t => t.s.state === 'down'); });
  const g = boot({ intro: INTRO_DONE, day: 1, t: 100, seed, kit: { gear: [{ id: 'axe', n: 1 }, { id: 'pick', n: 1 }, null, null, { id: 'shovel', n: 1 }], wear: [], dur: {} } });
  const { ui, frame } = g, L = ui.L, A = ui.actor, H = ui.islands[0].g;
  ui.castOff = true; ui.crabPause = true; ui.newsOff = true;
  const sap = ui.trees.find(t => t.young), stump = ui.trees.find(t => t.s.state === 'down' && t.wild0 === 'down');
  const standBy = t => { for (const [dx, dz] of [[0, 1.1], [0, -1.1], [1.1, 0], [-1.1, 0]]) { if (L.canStand(H, t.x + dx, t.z + dz)) { A.pos.set(t.x + dx, A.pos.y, t.z + dz); frame(2); return true; } } return false; };
  assert(standBy(sap) && ui.nearStump() && ui.nearStump().t === sap, 'the Shovelboard can dig a sapling');
  ui.startDig(sap); frame(Math.ceil(L.C.DIG_TIME / 0.016) + 10);
  assert(!ui.trees.includes(sap) && !L.isSolid(H, sap.cell.c, sap.cell.r), 'dug up: the tile is clear');
  const tree = ui.trees.find(t => t.isl === 0 && t.wild && t.s.state === 'up' && !t.young);
  tree.s.state = 'falling'; frame(120);
  assert.strictEqual(tree.s.state, 'down', 'a tree felled');
  const rock = ui.rocks.find(r => r.isl === 0 && r.wild && r.cell); rock.s.left = 1;
  const snap = g.snap();
  const back = boot(snap), u2 = back.ui;
  back.frame(3);
  const at = (list, k) => list.find(q => q.isl === 0 && q.cell && q.cell.c === k.c && q.cell.r === k.r);
  assert(!at(u2.trees, sap.cell), 'a reload: the dug-up sapling stays gone');
  assert.strictEqual(at(u2.trees, stump.cell).s.state, 'down', 'the stump is still a stump');
  assert.strictEqual(at(u2.trees, tree.cell).s.state, 'down', 'the tree you felled is still down');
  assert.strictEqual(at(u2.rocks, rock.cell).s.left, 1, 'the rock is still mined');
  // left alone, a stump grows back after a day; a sapling is a tree by the next sunrise
  const g3 = boot(undefined, { seed }), u3 = g3.ui;
  const st3 = u3.trees.find(t => t.s.state === 'down'), sp3 = u3.trees.find(t => t.young);
  assert(st3.s.timer >= L.C.REGROW * 0.99, 'a starting stump has a whole day to go');
  u3.newDay(); g3.frame(2);
  assert(!sp3.young && sp3.s.state === 'up', 'by the next sunrise the sapling is a tree');
  st3.s.timer = 0.01; g3.frame(90);
  assert.strictEqual(st3.s.state, 'up', 'and the stump, its day up, grows back');
  const errs = [g, back, g3].flatMap(x => x.errs);
  assert.strictEqual(errs.length, 0, 'no errors: ' + errs.join(' | '));
}, 120_000);
