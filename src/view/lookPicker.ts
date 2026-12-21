/**
 * The look picker: a short panel along the bottom of the screen for picking a character's look. One row of
 * tabs (Skin, Hair, Eyes, ...) and, under it, the choices for the tab you're on. A tab can hold more than one
 * row (hair style and hair colour). Tapping a choice calls `onPick` and redraws. The panel is short on
 * purpose, so the face it's picking for stays in view above it.
 *
 * DOM only and game-free (Brandon, Dec 21: it may move to game-starter once a second game uses it). The tabs,
 * the choices and their pictures come from the caller, freshly each time it draws, so a picture can follow
 * what's picked (hair drawn in the picked colour).
 */

export interface PickerChoice {
  id: string;
  name: string;
  /** A colour swatch (CSS colour), drawn as a round button. */
  swatch?: string;
  /** Or a picture: an inline <svg>. */
  art?: string;
}

export interface PickerRow {
  /** What the row picks (passed to onPick and looked up in picked()). */
  key: string;
  label: string;
  choices: PickerChoice[];
}

export interface PickerTab {
  label: string;
  rows: PickerRow[];
}

export interface LookPickerOptions {
  /** The tabs, left to right; called each time the picker draws. */
  tabs: () => PickerTab[];
  /** What's picked now, by row key. */
  picked: () => Record<string, string>;
  onPick: (key: string, id: string) => void;
  onDone: () => void;
  /** The done button's words, and the id it carries (for tests and styling). */
  done: { text: string; id?: string };
}

export interface LookPicker {
  /** Draws it, on the first tab (call when it opens). */
  start(): void;
  /** Draws it again on the same tab (after something it shows changed). */
  draw(): void;
  /** Switches tab, by index. */
  tab(i: number): void;
  readonly current: number;
}

/** Builds the picker inside `root` (an empty panel the caller shows and hides). */
export function createLookPicker(
  doc: Document,
  root: HTMLElement,
  opts: LookPickerOptions,
): LookPicker {
  root.classList.add('lpick');
  const tabsEl = doc.createElement('div');
  tabsEl.className = 'lp-tabs';
  tabsEl.setAttribute('role', 'tablist');
  const rowsEl = doc.createElement('div');
  rowsEl.className = 'lp-rows';
  rowsEl.setAttribute('role', 'tabpanel');
  const done = doc.createElement('button');
  done.type = 'button';
  done.className = 'lp-done';
  done.textContent = opts.done.text;
  if (opts.done.id) done.id = opts.done.id;
  done.addEventListener('click', () => {
    opts.onDone();
  });
  root.append(tabsEl, rowsEl, done);

  let current = 0;

  const chip = (row: PickerRow, c: PickerChoice, on: boolean): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'lchip' + (on ? ' on' : '');
    b.dataset['k'] = row.key;
    b.dataset['id'] = c.id;
    b.setAttribute('aria-label', c.name);
    b.setAttribute('aria-pressed', String(on));
    if (c.swatch) {
      b.classList.add('sw');
      b.style.setProperty('--sw', c.swatch);
    } else if (c.art) b.innerHTML = c.art;
    b.addEventListener('click', () => {
      opts.onPick(row.key, c.id);
      draw();
    });
    return b;
  };

  function draw(): void {
    const tabs = opts.tabs();
    if (current >= tabs.length) current = 0;
    const picked = opts.picked();
    tabsEl.innerHTML = '';
    tabs.forEach((t, i) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'lp-tab' + (i === current ? ' on' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(i === current));
      b.dataset['tab'] = String(i);
      b.textContent = t.label;
      b.addEventListener('click', () => {
        api.tab(i);
      });
      tabsEl.appendChild(b);
    });
    rowsEl.innerHTML = '';
    const tab = tabs[current];
    if (!tab) return;
    for (const row of tab.rows) {
      const r = doc.createElement('div');
      r.className = 'lp-row';
      r.setAttribute('role', 'group');
      r.setAttribute('aria-label', row.label);
      for (const c of row.choices) r.appendChild(chip(row, c, picked[row.key] === c.id));
      rowsEl.appendChild(r);
    }
  }

  const api: LookPicker = {
    start() {
      current = 0;
      draw();
    },
    draw,
    tab(i) {
      current = i;
      draw();
    },
    get current() {
      return current;
    },
  };
  return api;
}
