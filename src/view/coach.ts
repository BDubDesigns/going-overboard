/**
 * The tutorial pointer: a green ring pulsing round one thing on screen, a tip box saying what to do, and
 * an arrow from the tip to the ring. One piece, reused for every tutorial step: the steps themselves (what
 * to point at and what to say) live in src/data/tutorial.ts, and the view finds each step's element.
 *
 * Call `point(el, text)` to show it (or move it to a new target), `hide()` to take it away, and `follow()`
 * every frame so it keeps up with a target that moves or a sheet that opens. DOM only: no game rules here.
 */

export interface Coach {
  /** Point at `el` with `text` in the tip box. Calling again with another element or text moves it. */
  point(el: Element, text: string): void;
  hide(): void;
  /** Re-measure the target and put the ring, tip and arrow where they belong (cheap when nothing moved). */
  follow(): void;
  readonly on: boolean;
  readonly target: Element | null;
  readonly text: string;
}

/** Space between the target's edge and the ring, and from the ring to the tip box (px). */
const RING_PAD = 7;
const TIP_GAP = 64;
const EDGE = 12;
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

  function place(): void {
    if (!target) return;
    const view = doc.defaultView;
    const W = view?.innerWidth ?? 360;
    const H = view?.innerHeight ?? 640;
    const r = target.getBoundingClientRect();
    const tw = tip.offsetWidth || 220;
    const th = tip.offsetHeight || 48;
    const k = [r.left, r.top, r.width, r.height, W, H, tw, th].map(Math.round).join(',');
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
    const tx = Math.max(EDGE, Math.min(W - tw - EDGE, cx - tw / 2));
    const ty = below
      ? Math.min(H - th - EDGE, ry + rh + TIP_GAP)
      : Math.max(EDGE, ry - TIP_GAP - th);
    tip.style.left = `${tx}px`;
    tip.style.top = `${ty}px`;
    // the arrow: from the tip's near edge to the ring's near edge, bowed a little so it reads as drawn
    const sx = Math.max(tx + 24, Math.min(tx + tw - 24, cx));
    const sy = below ? ty - 6 : ty + th + 6;
    const ex = cx;
    const ey = below ? ry + rh + 6 : ry - 6;
    const bow = (ex - sx) * 0.35 + (below ? 18 : -18) * (ex >= sx ? -1 : 1);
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
    point(el, t) {
      if (el !== target) {
        // a new target: pop the ring in again
        ring.classList.remove('in');
        ring.getBoundingClientRect(); // restart the pop-in animation
        ring.classList.add('in');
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
