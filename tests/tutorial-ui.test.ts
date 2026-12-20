// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createCoach } from '../src/view/coach';
import { createItemCard } from '../src/view/itemCard';

const page = (): Window => {
  document.body.innerHTML = '<button id="t">Gear</button>';
  return window;
};

describe('the tutorial pointer', () => {
  it('rings a target with a tip and an arrow, moves to a new one, and hides', () => {
    const w = page();
    const doc = w.document;
    const coach = createCoach(doc);
    const root = doc.querySelector('.coach');
    expect(root?.classList.contains('hide')).toBe(true);
    const t = doc.getElementById('t');
    if (!t) throw new Error('no target');
    coach.point(t, 'Tap Gear');
    expect(coach.on && coach.target === t).toBe(true);
    expect(root?.classList.contains('hide')).toBe(false);
    expect(doc.querySelector('.coach-tip')?.textContent).toBe('Tap Gear');
    expect(doc.querySelector('.coach-arrow .line')?.getAttribute('d')).toMatch(
      /^M[\d.-]+ [\d.-]+ Q/,
    );
    expect(doc.querySelector('.coach-arrow .head')?.getAttribute('d')).toMatch(/^M.+L.+L/);
    // a new step reuses the same pieces
    const u = doc.createElement('div');
    doc.body.appendChild(u);
    coach.point(u, 'Drag it here');
    expect(doc.querySelectorAll('.coach').length).toBe(1);
    expect(coach.target).toBe(u);
    expect(doc.querySelector('.coach-tip')?.textContent).toBe('Drag it here');
    // a target that leaves the page takes the pointer with it
    u.remove();
    coach.follow();
    expect(coach.on).toBe(false);
    expect(root?.classList.contains('hide')).toBe(true);
  });
});

describe('the New item card', () => {
  it('shows an item and runs its close callback once, from the button or a key', () => {
    const w = page();
    const doc = w.document;
    const card = createItemCard(doc, { title: 'New item!', ok: 'Nice!' });
    const wrap = doc.querySelector('.icard-wrap');
    expect(wrap?.classList.contains('hide')).toBe(true);
    expect(wrap?.hasAttribute('data-ui')).toBe(true);
    let closed = 0;
    card.show({ icon: '<svg></svg>', name: 'Fire axe', about: 'Chops trees' }, () => closed++);
    expect(card.on).toBe(true);
    expect(wrap?.textContent).toContain('New item!');
    expect(wrap?.textContent).toContain('Fire axe');
    expect(wrap?.textContent).toContain('Chops trees');
    expect(wrap?.querySelector('.icard-pic svg')).not.toBeNull();
    doc.querySelector('.icard-ok')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(card.on).toBe(false);
    expect(closed).toBe(1);
    card.close();
    expect(closed).toBe(1);
    // reused for the next item, closed with Space
    card.show({ icon: '<svg></svg>', name: 'Ice pick' }, () => closed++);
    expect(doc.querySelector('.icard-about')?.classList.contains('hide')).toBe(true);
    w.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(card.on).toBe(false);
    expect(closed).toBe(2);
  });
});
