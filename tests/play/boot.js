// The play-through harness: runs the whole game in jsdom with real Three.js maths and a fake WebGL
// renderer, as the toy's own tests did. Each boot is a fresh page. The game's frames are stepped by
// hand (16 ms each) and chance runs from a seed, so a test is the same every run.
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import * as THREE_REAL from 'three';
import { Rng } from '../../src/core/rng';
import { createRules } from '../../src/core/rules';
import { readSave } from '../../src/core/save';
import { loadGameData } from '../../src/data';
import { createCoach } from '../../src/view/coach';
import { createItemCard } from '../../src/view/itemCard';
import { createLookPicker } from '../../src/view/lookPicker';

export const data = loadGameData();
const root = new URL('../../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8').replace(
  /<script[\s\S]*?<\/script>/g,
  '',
);
const game = readFileSync(new URL('src/view/legacy/game.js', root), 'utf8')
  .replace("import * as THREE from 'three';", '')
  .replace('export function startGame(', 'function startGame(');

export const stats = { renders: 0 };
class FakeRenderer {
  constructor() {
    this.shadowMap = {};
  }
  setPixelRatio() {}
  setSize() {}
  render(scene) {
    stats.renders++;
    scene.updateMatrixWorld();
  }
}
const THREE = { ...THREE_REAL, WebGLRenderer: FakeRenderer };

/** The opening done, as a save holds it (most play-throughs skip the opening: toy 11 has its own). */
export const INTRO_DONE = { step: 'done', guide: 'owliver', done: true };

/**
 * A fresh page with `save` in localStorage (undefined: nothing saved; a string: that text as is).
 * `pre(L)` can change the rules before the game starts. A seeded save the game would discard
 * throws, so a test's save can't silently become a new island.
 */
export function boot(save, opts = {}) {
  const dom = new JSDOM(html, {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    url: 'https://example.org/',
  });
  const w = dom.window;
  w.THREE = THREE;
  // The page has its own Math, and the rules use this one: both follow the seed. `CHANCE=7 npm test`
  // plays the same tests with different luck (where logs roll, which tasks come up).
  const chance = new Rng(Number(process.env.CHANCE ?? 1));
  Math.random = w.Math.random = () => chance.next();
  w.matchMedia = () => ({ matches: false });
  let cb = null;
  let now = 0;
  w.requestAnimationFrame = (f) => {
    cb = f;
  };
  const errs = [];
  w.addEventListener('error', (e) => errs.push(e.message));
  if (save !== undefined) {
    const text = typeof save === 'string' ? save : JSON.stringify(save);
    w.localStorage.setItem(data.saves.key, text);
    const read = readSave(text, data);
    if (read.kind === 'discarded' && !opts.discard)
      throw new Error('test save discarded: ' + read.problems.join('; '));
  }
  const L = createRules(data);
  // a brand new island lays out from the first seed, so play-throughs are the same every run
  L.newSeed = () => opts.seed ?? L.HOME_SEED;
  if (opts.pre) opts.pre(L);
  const logs = [];
  const store = {
    load() {
      const read = readSave(w.localStorage.getItem(data.saves.key), data);
      if (read.kind === 'discarded')
        logs.push({ name: 'save.discarded', values: { problems: read.problems } });
      return read.kind === 'ok' ? read.save : null;
    },
    write(text) {
      w.localStorage.setItem(data.saves.key, text);
      return true;
    },
  };
  w.eval(game + '\nwindow.startGame = startGame;');
  w.startGame({
    L,
    data,
    store,
    createCoach,
    createItemCard,
    createLookPicker,
    log: (name, values) => logs.push({ name, values }),
    onFrame: () => {},
  });
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      now += 16;
      const f = cb;
      cb = null;
      f(now);
    }
  };
  const ui = w.__ui;
  // Owliver's plaza visit (a while after the opening) stays off unless a test is about it
  if (!opts.plaza) ui.plazaOff = true;
  frame(opts.frames ?? 5);
  return {
    w,
    ui,
    L: ui.L,
    doc: w.document,
    errs,
    logs,
    frame,
    key: (k, d) => w.dispatchEvent(new w.KeyboardEvent(d ? 'keydown' : 'keyup', { key: k })),
    /** The save as the game would write it now. */
    snap: () => {
      ui.saveLocal(true);
      return JSON.parse(w.localStorage.getItem(data.saves.key));
    },
    local: () => JSON.parse(w.localStorage.getItem(data.saves.key)),
  };
}
