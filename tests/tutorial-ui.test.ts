// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createCoach, ringRadius } from '../src/view/coach';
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

describe("the ring takes its target's shape", () => {
  it('keeps a round target round and grows a rounded box evenly', () => {
    const round = '50% 48%';
    expect(
      ringRadius(
        {
          borderTopLeftRadius: round,
          borderTopRightRadius: round,
          borderBottomRightRadius: round,
          borderBottomLeftRadius: round,
        },
        7,
      ),
    ).toBe('50% 50% 50% 50% / 48% 48% 48% 48%');
    expect(
      ringRadius(
        {
          borderTopLeftRadius: '18px 22px',
          borderTopRightRadius: '22px 17px',
          borderBottomRightRadius: '17px 23px',
          borderBottomLeftRadius: '23px 18px',
        },
        7,
      ),
    ).toBe('25px 29px 24px 30px / 29px 24px 30px 25px');
    // nothing to read (a plain box): a gently rounded ring
    expect(ringRadius({}, 7)).toBe('21px 21px 21px 21px / 21px 21px 21px 21px');
  });

  it('copies the shape onto the ring when it points', () => {
    const w = page();
    const doc = w.document;
    const coach = createCoach(doc);
    const t = doc.getElementById('t');
    if (!t) throw new Error('no target');
    t.style.borderRadius = '50%';
    t.style.rotate = '2deg';
    coach.point(t, 'Tap Gear');
    const ring = doc.querySelector<HTMLElement>('.coach-ring');
    expect(ring?.style.borderRadius).toMatch(/^50%( 50%)*( \/ 50%( 50%)*)?$/); // round, however it's written
    expect(ring?.style.rotate).toBe('2deg');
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
