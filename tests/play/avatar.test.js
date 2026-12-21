// Your look (Dec 21): picked on a brand new island as you lift your face from the sand (toy 11 covers that), and
// any time from the pause Menu. Here: the Menu way, a saved look coming back, and the look in the gallery.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, data, INTRO_DONE } from './boot.js';

test('Your look: from the Menu, saved, and loaded back', () => {
  const lk = { skin: 'brown', hair: 'bob', hairColor: 'blonde', eyes: 'happy', nose: 'pointy', mouth: 'oh' };
  const g = boot({ intro: INTRO_DONE, day: 2, t: 120, look: lk }), { ui, doc, frame } = g;
  assert(ui.lookPicked && !ui.lookOpen, 'a saved look loads, and the editor stays shut');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ui.look)), lk, 'the saved look');
  assert.strictEqual(ui.doll.skull.material.color.getHex(), data.avatar.skins.find(o => o.id === 'brown').color, 'your skin');
  assert.strictEqual(ui.doll.arms[0].userData.hand.material.color.getHex(), data.avatar.skins.find(o => o.id === 'brown').color, 'your hands too');
  assert.strictEqual(ui.doll.faceG.children.length, 4, 'eyes, nose and mouth');
  // from the pause Menu
  ui.openPause(); frame(2);
  doc.getElementById('plook').click(); frame(5);
  const ed = doc.getElementById('looked');
  assert(ui.lookOpen && !ed.classList.contains('hide') && ui.menuOpen, 'Your look on the Menu opens the editor');
  assert(doc.getElementById('pause').classList.contains('hide'), 'in place of the Menu');
  const before = ui.camera.position.clone(); frame(60);
  { const hp = new g.w.THREE.Vector3(); ui.doll.head.getWorldPosition(hp); assert(ui.camera.position.distanceTo(hp) < 3 && before.distanceTo(ui.camera.position) > 1, 'the camera comes round to your face'); }
  const tab = label => [...ed.querySelectorAll('.lp-tab')].find(b => b.textContent === label).click();
  tab('Mouth'); ed.querySelector('.lchip[data-k="mouth"][data-id="smile"]').click();
  tab('Nose'); ed.querySelector('.lchip[data-k="nose"][data-id="none"]').click();
  assert.strictEqual(ui.look.mouth, 'smile');
  assert.strictEqual(ui.doll.faceG.children[2].children.length, 0, 'no nose: an empty sticker');
  doc.getElementById('lookok').click(); frame(2);
  assert(!ui.lookOpen && ed.classList.contains('hide') && !ui.menuOpen, "That's me! goes back to the game");
  assert.deepStrictEqual(g.snap().look, { ...lk, mouth: 'smile', nose: 'none' }, 'and it saves');
  // the gallery shows every face part and hair style
  ui.openGallery(); frame(2);
  const n = ['eyes', 'noses', 'mouths', 'hairs'].reduce((s, k) => s + data.avatar[k].length, 0);
  assert.strictEqual(doc.querySelectorAll('#galfaces .galcell').length, n, 'the gallery has every face part and hair style');
  ui.closeGallery();
  // a save from before looks existed: the starting look, no editor
  const g2 = boot({ intro: INTRO_DONE, day: 2, t: 120 });
  assert(!g2.ui.lookPicked && !g2.ui.lookOpen, 'an older save: the starting look, no editor');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g2.ui.look)), data.avatar.start);
  assert.strictEqual(g.errs.length + g2.errs.length, 0, 'no errors: ' + g.errs.concat(g2.errs).join(' | '));
});
