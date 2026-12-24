// The opening as a little film (Brandon, Dec 24): on a brand new island there are no controls while you lie on
// the beach and pick your look, only letterbox bars and a lens flare. Once you're up the controls come back.
// An island that's past the opening (or saved part way through it) has its controls from the start.
import assert from 'node:assert';
import { test } from 'vitest';
import { boot, INTRO_DONE } from './boot.js';

test('the opening hides the controls until you are up and have a look', () => {
  const g = boot(undefined);
  const { ui, frame, doc } = g, body = doc.body;
  frame(5);
  assert(body.classList.contains('cine'), 'no controls on a brand new island');
  assert(doc.querySelectorAll('.lbox').length === 2 && doc.getElementById('flare'), 'letterbox bars and a lens flare');
  for (let i = 0; i < 260 && !/wake up/.test(doc.getElementById('hint').textContent); i++) frame();
  assert(/wake up/.test(doc.getElementById('hint').textContent), '"Tap to wake up" still shows');
  ui.wakeUp(); frame();
  assert(doc.getElementById('lids').classList.contains('blink'), 'your eyes open with a blink');
  let picked = false;
  for (let i = 0; i < 900 && ui.intro.step === 'wake'; i++) {
    frame();
    if (ui.lookOpen && !picked) {
      picked = true;
      assert(body.classList.contains('cine') && body.classList.contains('picking'), 'still no controls while you pick your look (and no bars over it)');
      ui.finishLook();
    }
  }
  assert(picked, 'you picked your look');
  frame(2);
  assert(!body.classList.contains('cine') && body.classList.contains('cine-out'), 'once you are up, the controls ease back in');
  frame(120);
  assert(!body.classList.contains('cine-out'), 'and stay');
  assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
});

test('a saved island has its controls straight away', () => {
  for (const save of [{ intro: INTRO_DONE, day: 2, t: 100 }, { intro: { step: 'gear', guide: 'owliver', done: false }, day: 1, t: 50 }]) {
    const g = boot(save);
    g.frame(10);
    assert(!g.doc.body.classList.contains('cine') && !g.doc.body.classList.contains('cine-out'), 'controls on: ' + save.intro.step);
    assert.strictEqual(g.errs.length, 0, g.errs.join(' | '));
  }
});
