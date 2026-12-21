/**
 * The tutorial pointer: a green ring pulsing round one thing on screen, a tip box saying what to do, and
 * an arrow from the tip to the ring. One piece, reused for every tutorial step: the steps themselves (what
 * to point at and what to say) live in src/data/tutorial.ts, and the view finds each step's element.
 *
 * Call `point(el, text)` to show it (or move it to a new target), `hide()` to take it away, and `follow()`
 * every frame so it keeps up with a target that moves or a sheet that opens. DOM only: no game rules here.
 *
 * Rules (Brandon, Dec 21):
 *  - The ring takes the target's own shape: a round button gets a round ring, a rounded box gets the same
 *    rounded box. It's read from the target's computed border-radius (and its tilt), never drawn as a
 *    fixed shape, so a new target needs nothing extra.
 *  - The ring and the arrow are see-through, so a label under them stays readable, and the arrowhead
 *    stops a little short of the ring.
 */

export interface Coach {
  /** Point at `el` with `text` in the tip box. Calling again with another element or text moves it. */
  point(el: Element, text: string, from?: CoachFrom): void;
  hide(): void;
  /** Re-measure the target and put the ring, tip and arrow where they belong (cheap when nothing moved). */
  follow(): void;
  readonly on: boolean;
  readonly target: Element | null;
  readonly text: string;
}

/** Where the tip sits relative to the target: straight above or below it (the default), or off to one side
 * so the arrow comes in at a slant and misses a title or label right above the target. */
export type CoachFrom = 'straight' | 'right' | 'left';

/** One corner of a border-radius: horizontal and vertical, each a CSS length ("18px" or "50%"). */
type Corner = [string, string];
const CORNERS = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
] as const;
/** The ring's look when the target has no radius we can read (jsdom, or a plain box). */
const FALLBACK: Corner[] = [
  ['14px', '14px'],
  ['14px', '14px'],
  ['14px', '14px'],
  ['14px', '14px'],
];

/**
 * The ring's border-radius for a target: each corner as the target has it, a percentage kept as is (the ring
 * is the target grown evenly, so 50% stays round) and a pixel radius grown by `pad` so the ring runs parallel
 * to the target's edge.
 */
export function ringRadius(
  corners: Partial<Record<(typeof CORNERS)[number], string>>,
  pad: number,
): string {
  const read = (v: string | undefined): Corner | null => {
    const [h, w] = (v ?? '').trim().split(/\s+/).filter(Boolean);
    if (!h || (parseFloat(h) === 0 && !parseFloat(w ?? '0'))) return null;
    return [h, w ?? h];
  };
  const got = CORNERS.map((k) => read(corners[k]));
  const cs = got.every(Boolean) ? (got as Corner[]) : FALLBACK;
  const grow = (v: string) => (v.endsWith('%') ? v : `${Math.round(parseFloat(v) + pad)}px`);
  return `${cs.map((c) => grow(c[0])).join(' ')} / ${cs.map((c) => grow(c[1])).join(' ')}`;
}

/** Space between the target's edge and the ring, and from the ring to the tip box (px). */
const RING_PAD = 7;
const TIP_GAP = 64;
const EDGE = 12;
/** How far short of the ring the arrowhead stops, and how far a side tip sits off the target's middle (px). */
const ARROW_GAP = 9;
const SIDE = 70;
const SVG = 'http://www.w3.org/2000/svg';

export function createCoach(doc: Document): Coach {
  const root = doc.createElement('div');
  root.className = 'coach hide';
  root.setAttribute('aria-live', 'polite');
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'coach-arrow');
  svg.setAttribute('aria-hidden', 'true');
  const under = doc.createElementNS(SVG, 'path'); // the ink outline under the green line
  under.setAttribute('class', 'under');
  const line = doc.createElementNS(SVG, 'path');
  line.setAttribute('class', 'line');
  const headUnder = doc.createElementNS(SVG, 'path');
  headUnder.setAttribute('class', 'head-under');
  const head = doc.createElementNS(SVG, 'path');
  head.setAttribute('class', 'head');
  svg.append(under, line, headUnder, head);
  const ring = doc.createElement('div');
  ring.className = 'coach-ring';
  const tip = doc.createElement('div');
  tip.className = 'coach-tip';
  root.append(svg, ring, tip);
  doc.body.appendChild(root);

  let target: Element | null = null;
  let text = '';
  let key = '';
  let from: CoachFrom = 'straight';

  /** Copy the target's shape onto the ring: its corners (grown by the pad) and its tilt. */
  function shapeRing(el: Element): void {
    const view = doc.defaultView;
    const cs = view?.getComputedStyle ? view.getComputedStyle(el) : null;
    const corners: Partial<Record<(typeof CORNERS)[number], string>> = {};
    CORNERS.forEach((k) => {
      corners[k] = cs ? cs[k] : '';
    });
    ring.style.borderRadius = ringRadius(corners, RING_PAD);
    const tilt = cs?.rotate;
    ring.style.rotate = tilt && tilt !== 'none' ? tilt : '';
  }

  function place(): void {
    if (!target) return;
    const view = doc.defaultView;
    const W = view?.innerWidth ?? 360;
    const H = view?.innerHeight ?? 640;
    const r = target.getBoundingClientRect();
    const tw = tip.offsetWidth || 220;
    const th = tip.offsetHeight || 48;
    const k = [r.left, r.top, r.width, r.height, W, H, tw, th].map(Math.round).join(',') + from;
    if (k === key) return;
    key = k;
    // the ring: round the target, a little bigger, as round as the target is
    const rx = r.left - RING_PAD;
    const ry = r.top - RING_PAD;
    const rw = r.width + RING_PAD * 2;
    const rh = r.height + RING_PAD * 2;
    Object.assign(ring.style, {
      left: `${rx}px`,
      top: `${ry}px`,
      width: `${rw}px`,
      height: `${rh}px`,
    });
    // the tip: below a target in the top half of the screen, above one in the bottom half, kept on screen
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const below = cy < H / 2;
    const side = from === 'right' ? 1 : from === 'left' ? -1 : 0;
    const tcx = cx + side * (rw / 2 + SIDE);
    const tx = Math.max(EDGE, Math.min(W - tw - EDGE, tcx - tw / 2));
    let ty = below ? Math.min(H - th - EDGE, ry + rh + TIP_GAP) : Math.max(EDGE, ry - TIP_GAP - th);
    // a target inside a sheet or dialog: the tip goes outside it, so it never covers the sheet's own slots
    const box = target.closest('[role="dialog"]')?.getBoundingClientRect();
    if (box && box.height > 0)
      ty = below
        ? Math.min(H - th - EDGE, Math.max(ty, box.bottom + 18))
        : Math.max(EDGE, Math.min(ty, box.top - 18 - th));
    tip.style.left = `${tx}px`;
    tip.style.top = `${ty}px`;
    // the arrow: from the tip's near edge to just short of the ring's near edge, bowed a little so it reads
    // as drawn. From the side it aims at the ring's near corner, coming in at a slant.
    const sx = Math.max(tx + 24, Math.min(tx + tw - 24, side ? tcx : cx));
    const sy = below ? ty - 6 : ty + th + 6;
    const aimX = side ? cx + side * rw * 0.36 : cx;
    const edgeY = below ? ry + rh : ry;
    const len = Math.hypot(aimX - sx, edgeY - sy) || 1;
    const back = ARROW_GAP + 4; // the ring's own border, then the gap
    const ex = aimX + ((sx - aimX) / len) * back;
    const ey = edgeY + ((sy - edgeY) / len) * back;
    const bow = side ? 0 : (ex - sx) * 0.35 + (below ? 18 : -18) * (ex >= sx ? -1 : 1);
    const mx = (sx + ex) / 2 + bow * 0.4;
    const my = (sy + ey) / 2;
    const d = `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    under.setAttribute('d', d);
    line.setAttribute('d', d);
    // the arrowhead points along the curve's last stretch
    const ang = Math.atan2(ey - my, ex - mx);
    const L = 15;
    const wing = 0.55;
    const p1 = `${(ex - L * Math.cos(ang - wing)).toFixed(1)} ${(ey - L * Math.sin(ang - wing)).toFixed(1)}`;
    const p2 = `${(ex - L * Math.cos(ang + wing)).toFixed(1)} ${(ey - L * Math.sin(ang + wing)).toFixed(1)}`;
    const hd = `M${p1} L${ex.toFixed(1)} ${ey.toFixed(1)} L${p2}`;
    headUnder.setAttribute('d', hd);
    head.setAttribute('d', hd);
  }

  return {
    point(el, t, f = 'straight') {
      if (el !== target) {
        // a new target: pop the ring in again, in the new target's shape
        shapeRing(el);
        ring.classList.remove('in');
        ring.getBoundingClientRect(); // restart the pop-in animation
        ring.classList.add('in');
      }
      if (f !== from) {
        from = f;
        key = '';
      }
      target = el;
      if (t !== text) {
        text = t;
        tip.textContent = t;
      }
      root.classList.remove('hide');
      key = '';
      place();
    },
    hide() {
      target = null;
      text = '';
      key = '';
      root.classList.add('hide');
    },
    follow() {
      if (target && !target.isConnected) {
        this.hide();
        return;
      }
      place();
    },
    get on() {
      return target !== null;
    },
    get target() {
      return target;
    },
    get text() {
      return text;
    },
  };
}
