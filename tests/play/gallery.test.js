// The item art pass (Dec 21): tool heads share one outline between their icon and the tool in your hand, every
// item has its own picture, and the gallery (?gallery) shows them all, big, in solid black and small.
import assert from 'node:assert';
import * as THREE from 'three';
import { test } from 'vitest';
import { boot, data, INTRO_DONE } from './boot.js';

test('Item art: shared tool outlines, a picture for every item, and the gallery', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 120 }), { ui, doc, frame } = g, L = ui.L;
  // one outline per tool head: the icon draws it flat, the hand holds it extruded
  for (const id of ['axe', 'axe2', 'pick']) {
    assert(ui.itemSvg(id).includes(ui.TOOL_HEADS[id].head), id + ': the icon draws the shared outline');
    const h = ui.toolHead(id);
    const made = id === 'pick' ? 'LatheGeometry' : 'ExtrudeGeometry'; // the ice pick's round spike is its outline spun
    assert(h.userData.id === id && h.userData.paint.geometry.type === made, id + ': the 3D head is that outline, ' + made);
  }
  // the ice pick (Brandon, Dec 24): laughably small, and an ice pick, not a little pickaxe: one spike, no head across
  { // measured in the tool's own frame, so the way it's held doesn't tilt the box
    const size = o => { const b = new THREE.Box3(), inv = new THREE.Matrix4(); o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert();
      o.traverse(m => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); });
      return b.getSize(new THREE.Vector3()); };
    const pick = size(ui.doll.pickHead), axe = size(ui.doll.axeHead).length() + size(ui.doll.handle).length();
    assert(pick.length() < axe * 0.75 && pick.length() > 0.25, 'the ice pick is small but you can see it (' + pick.length().toFixed(2) + ' vs ' + axe.toFixed(2) + ')');
    const sorted = [pick.x, pick.y, pick.z].sort((a, b) => b - a);
    assert(sorted[0] > sorted[1] * 4, 'it is one long thin spike');
    assert(!ui.doll.handle.visible || ui.doll.tool !== 'pick', 'with its own stubby grip'); }
  assert.strictEqual(ui.toolHead('axe').userData.paint.material.color.getHex(), data.look.palette.fireAxe, 'the fire axe head is fire-axe red');
  assert.strictEqual(ui.doll.axeHead.userData.id, 'axe', 'the axe in your hand is that same head');
  assert(ui.ICONS.axe === ui.itemSvg('axe').replace(/^<svg[^>]*>|<\/svg>$/g, ''), 'the Chop button shows the item icon');
  // the tool you carry stays off the ground, idle and walking (Brandon, Dec 21: the axe head dragged in the sand)
  { const d = ui.doll;
    const lowest = () => { d.root.updateMatrixWorld(true); let m = Infinity;
      [d.handle, d.axeHead, d.axe2, d.pickHead].forEach(p => { if (!p.visible) return; p.traverse(o => { if (o.isMesh) m = Math.min(m, new THREE.Box3().setFromObject(o).min.y); }); });
      return m - d.root.position.y; };
    for (const [slot, id, tool] of [[0, 'axe', 'axe'], [0, 'axe2', 'axe'], [1, 'pick', 'pick']]) {
      ui.kit.gear[slot] = { id, n: 1 }; d.tool = 'none'; ui.holdTool(tool); frame(30);
      assert(lowest() > 0.15, id + ' carried clear of the ground (' + lowest().toFixed(2) + ')');
      for (let k = 0; k < 12; k++) { d.walk = 1; d.stride = k / 12 * Math.PI * 2; frame(1); d.walk = 1; d.stride = k / 12 * Math.PI * 2; ui.poseDoll(0);
        assert(lowest() > 0.15, id + ' clear of the ground mid-stride (' + lowest().toFixed(2) + ')'); }
      d.walk = 0; frame(3);
    }
    ui.kit.gear[0] = { id: 'axe', n: 1 }; d.tool = 'none'; ui.holdTool('axe'); frame(30); }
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
