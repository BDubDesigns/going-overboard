// Talk moves on only when you tap the bubble or the button (Brandon, Dec 24: a tap anywhere skipped lines, and the
// New item card popped up by itself at the end of a line, over what they were saying).
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, INTRO_DONE } from './boot.js';

test('a tap on the island leaves the line alone; the bubble and the button move it on; a gift waits for your tap', () => {
  const g = boot({ intro: INTRO_DONE, day: 2, t: 120 }), { ui, doc, w, frame } = g;
  frame(5);
  const tapAt = (el, x = 120, y = 300) => { const ev = new w.Event('pointerdown', { bubbles: true, cancelable: true }); Object.assign(ev, { clientX: x, clientY: y, pointerId: 3, pointerType: 'touch' }); el.dispatchEvent(ev); };
  const shovel = ui.kit.gear.findIndex(q => q && q.id === 'shovel'); if (shovel >= 0) ui.kit.gear[shovel] = null;
  ui.startTalk(['One line, long enough to take a moment to type itself out.', 'Here, have this.', 'And that is all.'], { give: { line: 1, item: 'shovel', to: 'gear' } });
  frame(3);
  const talk = doc.getElementById('talk'), canvas = doc.getElementById('c');
  assert(talk.hasAttribute('data-ui'), 'the bubble is something you tap');
  tapAt(canvas); frame(); assert(ui.talk.i === 0 && ui.talk.shown < ui.talk.lines[0].length, 'a tap on the island neither finishes the line');
  frame(300); tapAt(canvas); frame(); assert.strictEqual(ui.talk.i, 0, 'nor skips it');
  tapAt(talk); frame(); assert.strictEqual(ui.talk.i, 1, 'the bubble moves it on');
  frame(300);
  assert(ui.handOvers.length === 0 && !ui.card.on, 'the gift line types out and stays up: no card over it');
  tapAt(canvas); frame(); assert(ui.handOvers.length === 0, 'a tap elsewhere still does nothing');
  g.key(' ', true); g.key(' ', false); frame();
  assert(ui.handOvers.length === 1, 'the button (or its key) asks for the gift');
  for (let i = 0; i < 200 && !ui.card.on; i++) frame();
  assert(ui.card.on, 'then its card');
  ui.card.close(); frame(2);
  assert.strictEqual(ui.talk.i, 2, 'and closing the card carries on');
  assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
});
