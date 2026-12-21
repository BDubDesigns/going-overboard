// The item art pass (Dec 21): tool heads share one outline between their icon and the tool in your hand, every
// item has its own picture, and the gallery (?gallery) shows them all, big, in solid black and small.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, data, INTRO_DONE } from './boot.js';

test('Item art: shared tool outlines, a picture for every item, and the gallery', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 120 }), { ui, doc, frame } = g, L = ui.L;
  // one outline per tool head: the icon draws it flat, the hand holds it extruded
  for (const id of ['axe', 'axe2', 'pick']) {
    assert(ui.itemSvg(id).includes(ui.TOOL_HEADS[id].head), id + ': the icon draws the shared outline');
    const h = ui.toolHead(id);
    assert(h.userData.id === id && h.userData.paint.geometry.type === 'ExtrudeGeometry', id + ': the 3D head is that outline, extruded');
  }
  assert.strictEqual(ui.toolHead('axe').userData.paint.material.color.getHex(), data.look.palette.fireAxe, 'the fire axe head is fire-axe red');
  assert.strictEqual(ui.doll.axeHead.userData.id, 'axe', 'the axe in your hand is that same head');
  assert(ui.ICONS.axe === ui.itemSvg('axe').replace(/^<svg[^>]*>|<\/svg>$/g, ''), 'the Chop button shows the item icon');
  // every item has a picture of its own (no crate stand-ins)
  const crate = ui.itemSvg('nothing-at-all');
  const bare = Object.keys(L.ITEMS).filter(id => ui.itemSvg(id) === crate);
  assert.deepStrictEqual(bare, [], 'items still drawn as a crate: ' + bare.join(', '));
  // the gallery
  assert(!ui.galOpen && doc.getElementById('gallery').classList.contains('hide'), 'shut to start with');
  ui.openGallery(); frame(3);
  const gal = doc.getElementById('gallery');
  assert(ui.galOpen && !gal.classList.contains('hide') && ui.paused, 'open, and the world waits');
  const cells = gal.querySelectorAll('#galgrid .galcell');
  assert.strictEqual(cells.length, Object.keys(L.ITEMS).length, 'one cell per item');
  assert.strictEqual(gal.querySelectorAll('#galgrid .galcell.missing').length, 0, 'none missing');
  const c0 = cells[0];
  assert(c0.querySelector('.galbig svg') && c0.querySelector('.galsil svg') && c0.querySelector('.galsmall svg') && c0.querySelector('b').textContent, 'each big, in black and small, with its name');
  assert.strictEqual(gal.querySelectorAll('#galbtns .galcell').length, Object.keys(ui.ICONS).length, 'and every action button');
  assert.deepStrictEqual([...gal.querySelectorAll('#galtools b')].map(b => b.textContent), ['Fire axe', 'Sturdy axe', 'Ice pick', 'Claw gloves'], 'the tools as you hold them');
  doc.getElementById('galx').click(); frame(2);
  assert(!ui.galOpen && gal.classList.contains('hide') && !ui.paused, 'closes, and the world goes on');
  assert.strictEqual(g.errs.length, 0, 'no errors: ' + g.errs.join(' | '));
});
