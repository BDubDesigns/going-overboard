// The plaza (Dec 21): a while after the opening, Owliver comes over with the plaza sign. In build mode the sign
// shows the plaza's whole square as an outline: green tiles are clear, red ones have something in the way. You
// clear them (stumps and mined-out rocks count as clear), put the sign up, and the square turns to paving that
// nothing grows on and nothing else can be built on. Pick the sign up to move it. It all saves.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, data, INTRO_DONE } from './boot.js';

const PZ = data.plaza;

test('the plaza: Owliver hands you the sign; clear the square and put it up', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 100, uni: { met: true, name: 'Clover' }, bar: [{ id: 'axe', n: 1 }] }, { plaza: true });
  const { ui, frame, doc } = g, L = ui.L, A = ui.actor, H = ui.islands[0].g, home = ui.islands[0];
  const has = id => L.countOf(ui.bar, id);
  ui.castOff = true;
  // he comes over once things are calm, and hands you the sign
  let i = 0;
  for (; i < 4000 && !(ui.plaza.step === 'asked' && !ui.talk); i++) {
    frame();
    if (ui.card.on) ui.card.close();
    else if (ui.talk && !ui.talk.wait) ui.nextTalk();
  }
  frame(2);
  assert.strictEqual(ui.plaza.step, 'asked', 'Owliver came over with the job');
  assert(i * 0.016 >= PZ.wait, 'not straight away: after a calm while (' + (i * 0.016).toFixed(1) + ' s)');
  assert.strictEqual(has(PZ.sign), 1, 'the sign is in your bar');
  assert.strictEqual(doc.querySelector('#job span').textContent, PZ.pill, 'the quest pill says to put it up');
  // a square with trees and rocks in it, all on land you can walk to, with room to stand north of it
  const half = Math.floor(PZ.size / 2);
  let spot = null;
  for (let r = 3; r < 16 && !spot; r++)
    for (let c = 3; c < H.w - 3 && !spot; c++) {
      const b = ui.plazaSquare(c, r).map(q => ui.plazaBlock(q.c, q.r));
      const me = { c, r: r - half - 1 };
      if (b.every(x => x === '' || x === 'tree' || x === 'rock') && b.includes('tree') && b.includes('rock') && L.walkTile(H, me.c, me.r) && home.onFoot(me.c, me.r)) spot = { c, r, me };
    }
  assert(spot, 'a square with a tree and a rock in it');
  const p = L.center(H, spot.me.c, spot.me.r);
  A.pos.set(p.x, A.pos.y, p.z); A.yaw = 0; // facing south (down the screen): the square is in front of you
  ui.setBuild(true); ui.tapSlot(ui.bar.findIndex(q => q && q.id === PZ.sign)); frame(2);
  assert(ui.build.plaza, 'the sign shows the plaza square');
  assert.strictEqual(JSON.stringify(ui.build.cell), JSON.stringify({ c: spot.c, r: spot.r }), 'its near edge is the tile in front of you');
  assert.strictEqual(ui.build.why, 'plazaClear', 'something is in the way');
  const blocks = ui.build.blocks;
  ui.doAction(); frame();
  assert(!ui.placed.some(q => q.id === PZ.sign), "it won't go down yet");
  assert(/Clear the red tiles first/.test(doc.getElementById('hint').textContent), 'it says to clear the red tiles: ' + doc.getElementById('hint').textContent);
  assert(/tree/.test(doc.getElementById('hint').textContent) && /rock/.test(doc.getElementById('hint').textContent), 'and what is in the way');
  // chop the trees and mine the rocks out: a stump still has to go
  const sq = ui.plazaSquare(spot.c, spot.r), stumps = [];
  sq.forEach((q, k) => {
    if (blocks[k] === 'tree') { const t = ui.trees.find(x => x.isl === 0 && x.cell.c === q.c && x.cell.r === q.r); ui.treeGone(t); stumps.push(t); }
    if (blocks[k] === 'rock') { const rk = ui.rocks.find(x => x.isl === 0 && x.cell && x.cell.c === q.c && x.cell.r === q.r); rk.s.left = 0; }
  });
  A.pos.set(p.x, A.pos.y, p.z); A.yaw = 0; frame(2);
  assert.strictEqual(ui.build.why, 'plazaClear', 'stumps are still in the way');
  assert(ui.build.blocks.includes('stump') && !ui.build.blocks.includes('rock'), 'stumps red, mined-out rocks clear');
  ui.setBuild(false);
  // dig the stumps up with the Shovelboard Owliver handed over
  assert.strictEqual(L.equipped(ui.kit, 'shovel'), 'shovel', 'the Shovelboard is on');
  for (const t of stumps) {
    A.pos.set(t.x, A.pos.y, t.z - 1.4); frame(2);
    assert.strictEqual(ui.target && ui.target.kind, 'stump', 'facing a stump');
    ui.doAction();
    assert(ui.dig, 'digging');
    frame(Math.ceil(data.tuning.DIG_TIME / 0.016) + 5);
    assert(!ui.trees.includes(t), 'the stump is gone for good');
    assert(!L.isSolid(H, t.cell.c, t.cell.r), 'its tile is clear');
  }
  A.pos.set(p.x, A.pos.y, p.z); A.yaw = 0; ui.setBuild(true); ui.tapSlot(ui.bar.findIndex(q => q && q.id === PZ.sign)); frame(2);
  assert.strictEqual(ui.build.why, 'ok', 'all clear: no trees, no stumps, rocks mined out');
  ui.doAction(); frame(5);
  const sign = ui.placed.find(q => q.id === PZ.sign);
  assert(sign && sign.c === spot.c && sign.r === spot.r, 'the sign goes up in the middle');
  assert.strictEqual(ui.plaza.step, 'built');
  assert.strictEqual(ui.plazaSet.size, PZ.size * PZ.size, 'the whole square is plaza');
  assert(!ui.build.on, 'build mode closes');
  assert.strictEqual(has(PZ.sign), 0);
  assert(sq.every(q => !ui.trees.some(t => t.isl === 0 && t.cell.c === q.c && t.cell.r === q.r)), 'no trees or stumps on it');
  assert(sq.every(q => !ui.rocks.some(x => x.isl === 0 && x.cell && x.cell.c === q.c && x.cell.r === q.r)), 'no rocks either');
  // Owliver comes over to say well done
  for (let k = 0; k < 600 && !ui.talk; k++) frame();
  assert(ui.talk && ui.talk.who === ui.gd, 'Owliver has a word about it');
  while (ui.talk) { if (!ui.talk.wait) ui.nextTalk(); frame(); }
  // nothing else can be built on it
  const lampK = { c: spot.c - 1, r: spot.r - 1 };
  ui.gain('lamp', 1); ui.setBuild(true); ui.tapSlot(ui.bar.findIndex(q => q && q.id === 'lamp'));
  const lp = L.center(H, lampK.c, lampK.r - 1); A.pos.set(lp.x, A.pos.y, lp.z); A.yaw = 0; frame(2);
  assert.strictEqual(ui.build.why, 'plaza', 'nothing else goes on the plaza');
  ui.setBuild(false);
  // nothing grows on it: the sunrise's new trees skip it
  const day0 = ui.clock.day;
  for (let d = 0; d < 6; d++) { ui.newsOff = false; ui.clock.t = data.tuning.DAY - 0.02; frame(5); }
  assert(ui.clock.day >= day0 + 5, 'some sunrises went by');
  assert(!ui.trees.some(t => t.isl === 0 && ui.inPlaza(t.cell.c, t.cell.r)), 'no tree on the plaza');
  // it saves and comes back
  const saved = g.snap();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(saved.plaza)), { step: 'built', c: spot.c, r: spot.r }, 'the save keeps it');
  const g2 = boot(saved);
  assert.strictEqual(g2.ui.plaza.step, 'built');
  assert.strictEqual(g2.ui.plazaSet.size, PZ.size * PZ.size, 'the paving comes back');
  // pick the sign up to move it: the plaza goes with it
  const s2 = g2.ui.placed.find(q => q.id === PZ.sign);
  assert(g2.ui.pickUp(s2), 'picked up');
  assert.strictEqual(g2.ui.plazaSet.size, 0, 'the plaza goes with its sign');
  assert.strictEqual(g2.ui.plaza.step, 'asked');
  assert.strictEqual(g2.ui.L.countOf(g2.ui.bar, PZ.sign), 1, 'the sign is back in your bar');
  const errs = g.errs.concat(g2.errs);
  assert.strictEqual(errs.length, 0, 'no errors: ' + errs.join(' | '));
});

test('a lost sign: Owliver carves a spare', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 100, plaza: { step: 'asked', c: -1, r: -1 }, kit: { gear: [null, null, null, null, { id: 'shovel', n: 1 }], wear: [], dur: {} } });
  const { ui, frame } = g;
  assert.strictEqual(ui.plaza.step, 'asked');
  assert.strictEqual(ui.L.countOf(ui.bar, PZ.sign), 0, 'no sign');
  const gp = ui.gd.pos;
  ui.actor.pos.set(gp.x, ui.actor.pos.y, gp.z + 1.2); frame(3);
  ui.chatGuide(ui.gd);
  for (let k = 0; k < 600 && ui.talk; k++) { frame(); if (ui.card.on) ui.card.close(); else if (ui.talk && !ui.talk.wait) ui.nextTalk(); }
  assert.strictEqual(ui.L.countOf(ui.bar, PZ.sign), 1, 'a spare sign');
  assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
});

// Brandon, Dec 21: your unicorn and the next castaway came too early. Both wait until the plaza is up.
test('your unicorn and the Emperor wait for the plaza', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 100, bar: [{ id: 'axe', n: 1 }] }, { plaza: true });
  const { ui, frame } = g, L = ui.L, H = ui.islands[0].g;
  ui.quests.counts.crab = 1; // the Emperor's own gate (the phone, a crab bonked) is open
  const busy = () => { if (ui.card.on) ui.card.close(); else if (ui.talk && !ui.talk.wait) ui.nextTalk(); };
  for (let i = 0; i < 3500; i++) { frame(); busy(); }
  assert.strictEqual(ui.plaza.step, 'asked', 'Owliver gave you the plaza job');
  assert(ui.uni.state === 'idle' && !ui.uni.firstCome && !ui.uni.met, 'your unicorn is still waiting in the meadow');
  assert.strictEqual(Object.keys(ui.cast).length, 0, 'nobody else has washed up');
  // put the plaza up on clear ground
  let spot = null;
  for (let r = 3; r < 16 && !spot; r++) for (let c = 3; c < H.w - 3 && !spot; c++) if (ui.plazaSquare(c, r).every(q => ui.plazaBlock(q.c, q.r) === '')) spot = { c, r };
  assert(spot, 'a clear square');
  ui.placePlaza(spot.c, spot.r, true);
  let came = false, washed = false;
  for (let i = 0; i < 4000 && !(came && washed); i++) { frame(); busy(); if (ui.uni.firstCome || ui.uni.needName || ui.uni.met) came = true; if (Object.keys(ui.cast).length) washed = true; }
  assert(came, 'then your unicorn comes to say hi');
  assert(washed, 'and the Emperor washes up');
  assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
});

test('the Shovelboard: digging takes a while, walking away stops it, no shovel says so', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 100, uni: { met: true, name: 'Clover' }, kit: { gear: [{ id: 'axe', n: 1 }, null, null, null, { id: 'shovel', n: 1 }], wear: [], dur: {} } });
  const { ui, frame, doc } = g, A = ui.actor;
  const t = ui.trees.filter(x => x.isl === 0 && x.s.state === 'up').sort((a, b) => Math.hypot(a.x - A.pos.x, a.z - A.pos.z) - Math.hypot(b.x - A.pos.x, b.z - A.pos.z))[0];
  ui.treeGone(t);
  A.pos.set(t.x, A.pos.y, t.z - 1.4); frame(2);
  assert.strictEqual(ui.target && ui.target.kind, 'stump');
  assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'), 'Dig', 'the button digs');
  ui.doAction(); frame(Math.ceil(data.tuning.DIG_TIME / 0.016 / 2));
  assert(ui.dig && ui.trees.includes(t), 'half way: still digging');
  g.key('s', true); frame(3); g.key('s', false); frame(2);
  assert(!ui.dig && ui.trees.includes(t) && t.s.state === 'down', 'walking away stops it; the stump stays');
  // and it doesn't regrow in a hurry: a whole game day
  frame(Math.ceil(60 / 0.016)); assert.strictEqual(t.s.state, 'down', 'still a stump a minute later');
  // no shovel on: it says so
  ui.kit.gear[4] = null; A.pos.set(t.x, A.pos.y, t.z - 1.4); frame(2);
  ui.doAction(); frame();
  assert(!ui.dig && /shovel/i.test(doc.getElementById('hint').textContent), 'no shovel: a hint about the Shovel slot');
  assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
});
