import type { Castaway, Creature, GameData } from '../data';
import { dayRng, Rng } from './rng';
import type { SaveData } from './save';
import type {
  Cast,
  CastState,
  Cell,
  Clock,
  Dex,
  DexEntry,
  Fire,
  Grid,
  Ground,
  Health,
  Intro,
  Kit,
  Mob,
  Quests,
  Rand,
  Rock,
  Sky,
  Slot,
  Slots,
  Stack,
  Swing,
  SwingEvent,
  Task,
  Tree,
} from './types';

/* The game's rules, ported from Unicorn Island toy 16's rules script (`L`). No three.js, no DOM.
   createRules(data) returns the same functions the toy had, reading every number and table from the
   validated data, so the view calls them exactly as before. Behaviour is unchanged unless a comment says. */

const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The four-way neighbours of a tile. */
function around(c: number, r: number): Cell[] {
  return DIRS.map(([dc, dr]) => ({ c: c + dc, r: r + dr }));
}

function shuffled<T>(list: readonly T[], rand: Rand): T[] {
  const a = list.slice();
  for (let q = a.length - 1; q > 0; q--) {
    const j = Math.floor(rand() * (q + 1));
    const t = a[q] as T;
    a[q] = a[j] as T;
    a[j] = t;
  }
  return a;
}

export type Rules = ReturnType<typeof createRules>;

export function createRules(data: GameData) {
  const C = data.tuning;
  const { maps, ground: GROUND, heights: HEIGHT, unicornNames: NAMES } = data.world;
  const {
    gear: GEAR,
    catalog: CATALOG,
    recipes: RECIPES,
    cats: CATS,
    tiers: TIER,
    items: ITEMS,
    sockets: SOCKETS,
    cook: COOK,
    cooks: COOKS,
  } = data.items;
  const { creatures: CREATURES, creatureIds: CREATURE_IDS, bestiary } = data.creatures;
  const { gaits: GAITS, castaways: CASTAWAYS, speech } = data.castaways;
  const Q = { TASKS: data.quests.phone.tasks, DOUBLE: data.quests.phone.double };
  const { tasks: TASKS, goals: GOALS, goalPay: GOAL_PAY, events: EVENTS } = data.quests;
  const TASK = Object.fromEntries(TASKS.map((t) => [t.k, t]));
  const GUIDES = Object.fromEntries(Object.entries(CASTAWAYS).filter(([, c]) => c.first));
  const GUIDE_IDS = Object.keys(GUIDES);
  const CAST_IDS = Object.keys(CASTAWAYS);
  const BOG_SAYS = CREATURES['bog']?.says ?? {};

  function joyVec(dx: number, dy: number, R?: number) {
    const rad = R ?? C.JOY_R;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return { x: 0, y: 0, m: 0, kx: 0, ky: 0 };
    const c = Math.min(d, rad);
    let m = c / rad;
    m = m < C.DEAD ? 0 : (m - C.DEAD) / (1 - C.DEAD);
    return { x: (dx / d) * m, y: (dy / d) * m, m, kx: (dx / d) * c, ky: (dy / d) * c };
  }

  /* ---------- the tile grid ---------- */
  // A grid sits centred on (cx,cz). Tile (c,r) covers x in [x0+c*T, x0+(c+1)*T), same for z.
  function makeGrid(rows: readonly string[], cx?: number, cz?: number): Grid {
    const h = rows.length;
    const w = rows[0]?.length ?? 0;
    const g: Grid = { w, h, cx: cx ?? 0, cz: cz ?? 0, ground: [], solid: [], marks: {} };
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const ch = (rows[r] ?? '').charAt(c);
        const i = r * w + c;
        g.ground[i] = GROUND[ch] ?? null;
        g.solid[i] = 0;
        (g.marks[ch] ??= []).push({ c, r });
      }
    return g;
  }
  const inGrid = (g: Grid, c: number, r: number): boolean => c >= 0 && r >= 0 && c < g.w && r < g.h;
  const groundOf = (g: Grid, c: number, r: number): Ground | null =>
    inGrid(g, c, r) ? (g.ground[r * g.w + c] ?? null) : null;
  const solidAt = (g: Grid, c: number, r: number): number => g.solid[r * g.w + c] ?? 0;
  const isSolid = (g: Grid, c: number, r: number): boolean =>
    inGrid(g, c, r) && solidAt(g, c, r) > 0;
  // 1 = a blocker with a margin round it (tree, rock, lamp); 2 = fills the whole tile edge to edge (fence)
  function setSolid(g: Grid, c: number, r: number, on: boolean | number): void {
    if (inGrid(g, c, r)) g.solid[r * g.w + c] = on === true ? 1 : on === false ? 0 : on;
  }
  function cellAt(g: Grid, x: number, z: number): Cell {
    return {
      c: Math.floor((x - g.cx) / C.TILE + g.w / 2),
      r: Math.floor((z - g.cz) / C.TILE + g.h / 2),
    };
  }
  function center(g: Grid, c: number, r: number): { x: number; z: number } {
    return { x: g.cx + (c + 0.5 - g.w / 2) * C.TILE, z: g.cz + (r + 0.5 - g.h / 2) * C.TILE };
  }
  function groundAt(g: Grid, x: number, z: number): Ground | null {
    const k = cellAt(g, x, z);
    return groundOf(g, k.c, k.r);
  }
  function heightAt(g: Grid, x: number, z: number): number | null {
    const t = groundAt(g, x, z);
    return t ? HEIGHT[t] : null;
  }
  // Can a walker of half-width rr stand at (x,z)? All four corners on land, and no overlap with a blocker.
  function canStand(g: Grid, x: number, z: number, rr: number = C.BODY): boolean {
    for (const cx of [x - rr, x + rr])
      for (const cz of [z - rr, z + rr]) if (!groundAt(g, cx, cz)) return false;
    const a = cellAt(g, x - rr, z - rr);
    const b = cellAt(g, x + rr, z + rr);
    for (let c = a.c; c <= b.c; c++)
      for (let r = a.r; r <= b.r; r++) {
        if (!isSolid(g, c, r)) continue;
        const p = center(g, c, r);
        const half = C.TILE / 2 - (solidAt(g, c, r) === 2 ? 0 : C.INSET);
        if (Math.abs(x - p.x) < half + rr && Math.abs(z - p.z) < half + rr) return false;
      }
    return true;
  }
  // Move toward (nx,nz); if blocked, slide along whichever axis is free.
  function move(
    g: Grid,
    x: number,
    z: number,
    nx: number,
    nz: number,
    rr?: number,
  ): [number, number] {
    if (canStand(g, nx, nz, rr)) return [nx, nz];
    if (canStand(g, nx, z, rr)) return [nx, z];
    if (canStand(g, x, nz, rr)) return [x, nz];
    return [x, z];
  }
  const walkTile = (g: Grid, c: number, r: number): boolean =>
    !!groundOf(g, c, r) && !isSolid(g, c, r);

  /** Breadth-first search over tiles, from `from` to `to`; `next` gives the tiles you can step to.
   *  If the goal tile is solid, the path ends beside it. */
  function search(
    g: Grid,
    from: Cell,
    to: Cell,
    next: (n: Cell) => (Cell | null)[],
  ): Cell[] | null {
    const key = (k: Cell): number => k.r * g.w + k.c;
    const prev = new Map<number, Cell>();
    const seen = new Set<number>([key(from)]);
    const q: Cell[] = [from];
    while (q.length) {
      let n = q.shift() as Cell;
      const done =
        (n.c === to.c && n.r === to.r) ||
        (isSolid(g, to.c, to.r) && Math.abs(n.c - to.c) + Math.abs(n.r - to.r) === 1);
      if (done) {
        const out = [n];
        for (let p = prev.get(key(n)); p; p = prev.get(key(n))) {
          n = p;
          out.unshift(n);
        }
        return out;
      }
      for (const k of next(n)) {
        if (!k || seen.has(key(k))) continue;
        seen.add(key(k));
        prev.set(key(k), n);
        q.push(k);
      }
    }
    return null;
  }
  // Shortest tile path (4-way). If the goal tile is solid, the path ends beside it.
  function path(g: Grid, from: Cell, to: Cell): Cell[] | null {
    return search(g, from, to, (n) =>
      around(n.c, n.r).map((k) => (walkTile(g, k.c, k.r) ? k : null)),
    );
  }
  // How many open tiles can be reached from (c,r)? (Checks nothing gets walled off.)
  function reachCount(g: Grid, c: number, r: number): number {
    const seen = new Set<number>([r * g.w + c]);
    const q: Cell[] = [{ c, r }];
    let n = 0;
    while (q.length) {
      const k = q.shift() as Cell;
      n++;
      for (const m of around(k.c, k.r)) {
        if (walkTile(g, m.c, m.r) && !seen.has(m.r * g.w + m.c)) {
          seen.add(m.r * g.w + m.c);
          q.push(m);
        }
      }
    }
    return n;
  }
  function openCount(g: Grid): number {
    let n = 0;
    for (let i = 0; i < g.w * g.h; i++) if (g.ground[i] && !g.solid[i]) n++;
    return n;
  }
  // True if no other blocker touches this tile, diagonals included, so there's always a one-tile gap.
  function spaced(g: Grid, c: number, r: number): boolean {
    for (let dc = -1; dc <= 1; dc++)
      for (let dr = -1; dr <= 1; dr++) if ((dc || dr) && isSolid(g, c + dc, r + dr)) return false;
    return true;
  }
  /* ---------- the home island's wild layout (Dec 21, the plaza slice) ----------
     North of the river the home map is only ground; its trees (T, P blossom), rocks (R) and flowers (f) are
     picked from the island's seed (data.world.wild). Groves and rock piles grow round cluster centres; every
     blocker is spaced (never touching another), never walls any tile off and never cuts the way to the dock;
     the start, the workbench and the river bank keep clear ground; a couple of trees stand near the start. */
  const HOME_SEED = 1; // the layout of an island saved before seeds (and the tests' default)
  /** Where you wash up on a brand new island: the sand tile nearest the start that you can walk on, off
   *  the dock (and the tile round it). `foot` says which tiles you can reach on foot. */
  function wakeSpot(g: Grid, foot: (c: number, r: number) => boolean): Cell | null {
    const s = g.marks['@']?.[0];
    if (!s) return null;
    const dock = g.marks['D'] ?? [];
    let best: Cell | null = null;
    let bd = Infinity;
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++) {
        if (groundOf(g, c, r) !== 'sand' || !walkTile(g, c, r) || !foot(c, r)) continue;
        if (dock.some((k) => Math.abs(k.c - c) <= 1 && Math.abs(k.r - r) <= 1)) continue;
        const d = Math.hypot(c - s.c, r - s.r);
        if (d < bd) {
          bd = d;
          best = { c, r };
        }
      }
    return best;
  }
  /** The open ground round where you wash up (data.world.wild.wake): no tree or rock ever stands in it, so
   *  the close-up camera, the birds, picking your look and getting up all have room. */
  function inWakeZone(spot: Cell | null, k: Cell): boolean {
    const z = data.world.wild.wake;
    return (
      !!spot &&
      Math.abs(k.c - spot.c) <= z.side &&
      k.r - spot.r >= -z.behind &&
      k.r - spot.r <= z.toCamera
    );
  }
  function homeMap(seed: number): string[] {
    const Wd = data.world.wild;
    const rows = maps.home.map((row) => row.split(''));
    const g = makeGrid(maps.home);
    const start = g.marks['@']?.[0];
    const bench = g.marks['W']?.[0];
    const moor = g.marks['B']?.[0];
    const dock = (g.marks['D'] ?? []).find(
      (d) => moor && Math.abs(d.c - moor.c) + Math.abs(d.r - moor.r) === 1,
    );
    if (!start) return maps.home.slice();
    const rand = new Rng(seed);
    const count = ([a, b]: readonly [number, number]): number => rand.int(a, Math.max(a, b));
    if (bench) setSolid(g, bench.c, bench.r, true);
    const foot = landFrom(g, start.c, start.r);
    const cheb = (a: Cell, b: Cell): number => Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
    const open: Cell[] = [];
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++)
        if (rows[r]?.[c] === 'g' && foot[`${c},${r}`]) open.push({ c, r });
    const river = g.marks['r'] ?? [];
    const wake = wakeSpot(g, (c, r) => !!foot[`${c},${r}`]);
    const kept = (k: Cell): boolean =>
      [start, bench].some((m) => m !== undefined && cheb(k, m) <= Wd.clear) || inWakeZone(wake, k);
    // the river bank stays open, so your unicorn always has room to land a leap
    const bank = (k: Cell): boolean => river.some((m) => cheb(k, m) <= 2);
    let reach = reachCount(g, start.c, start.r);
    const put = (k: Cell, ch: string): boolean => {
      if (rows[k.r]?.[k.c] !== 'g' || !foot[`${k.c},${k.r}`] || kept(k)) return false;
      if (ch !== 'f') {
        if (!spaced(g, k.c, k.r) || bank(k)) return false;
        setSolid(g, k.c, k.r, true);
        const now = reachCount(g, start.c, start.r);
        if (now !== reach - 1 || (dock && !path(g, start, dock))) {
          setSolid(g, k.c, k.r, false);
          return false;
        }
        reach = now;
      }
      (rows[k.r] as string[])[k.c] = ch;
      return true;
    };
    // somewhere round a centre, nearer more often than not
    const round = (o: Cell, spread: number): Cell => {
      const a = rand.next() * Math.PI * 2;
      const d = Math.sqrt(rand.next()) * spread;
      return { c: Math.round(o.c + Math.cos(a) * d), r: Math.round(o.r + Math.sin(a) * d) };
    };
    // just past the wake patch toward the camera: only low things (stumps, saplings, rocks), short enough that
    // the close-up stays clear. They may touch each other (they're low), but never wall anything off.
    if (wake) {
      const F = Wd.front,
        z = Wd.wake,
        strip: Cell[] = [];
      for (let dr = z.toCamera + 1; dr <= z.toCamera + F.rows; dr++)
        for (let dc = -z.side; dc <= z.side; dc++) strip.push({ c: wake.c + dc, r: wake.r + dr });
      let n = count(F.fill);
      for (const k of shuffled(strip, () => rand.next())) {
        if (n <= 0) break;
        if (rows[k.r]?.[k.c] !== 'g' || !foot[`${k.c},${k.r}`] || bank(k) || kept(k)) continue;
        const roll = rand.next(),
          ch = roll < F.stump ? 'S' : roll < F.stump + F.sapling ? 'y' : 'R';
        setSolid(g, k.c, k.r, true);
        const now = reachCount(g, start.c, start.r);
        if (now !== reach - 1 || (dock && !path(g, start, dock))) {
          setSolid(g, k.c, k.r, false);
          continue;
        }
        reach = now;
        (rows[k.r] as string[])[k.c] = ch;
        n--;
      }
    }
    // two trees near the start, for the first job
    let near = 0;
    for (const k of shuffled(open, () => rand.next())) {
      if (near >= 2) break;
      const d = cheb(k, start);
      if (d >= Wd.nearStart[0] && d <= Wd.nearStart[1] && put(k, 'T')) near++;
    }
    // cluster centres, spread apart
    const centres: Cell[] = [];
    for (const k of shuffled(open, () => rand.next()))
      if (!kept(k) && centres.every((m) => cheb(k, m) >= Wd.apart)) centres.push(k);
    let ci = 0;
    const groves = count(Wd.groves);
    for (let i = 0; i < groves && ci < centres.length; i++) {
      const o = centres[ci++] as Cell;
      const ch = rand.next() < Wd.pinkGrove ? 'P' : 'T';
      let n = count(Wd.groveTrees);
      for (let t = 0; t < 40 && n > 0; t++) if (put(round(o, Wd.groveSpread), ch)) n--;
    }
    const piles = count(Wd.rockPiles);
    for (let i = 0; i < piles && ci < centres.length; i++) {
      const o = centres[ci++] as Cell;
      let n = count(Wd.pileRocks);
      for (let t = 0; t < 30 && n > 0; t++) if (put(round(o, 1.6), 'R')) n--;
    }
    let lone = count(Wd.loneTrees);
    for (const k of shuffled(open, () => rand.next())) {
      if (lone <= 0) break;
      if (put(k, 'T')) lone--;
    }
    let fl = count(Wd.flowers);
    for (const k of shuffled(open, () => rand.next())) {
      if (fl <= 0) break;
      if (put(k, 'f')) fl--;
    }
    return rows.map((row) => row.join(''));
  }
  /** A seed for a brand new island. */
  const newSeed = (): number => 1 + Math.floor(Math.random() * 2147483646);

  // Every land tile you can get to on foot from (c,r), ignoring what stands on it. Keys are "c,r".
  // Land the river cuts off (Starflower Meadow) isn't in it.
  function landFrom(g: Grid, c: number, r: number): Record<string, 1> {
    const seen: Record<string, 1> = { [`${c},${r}`]: 1 };
    const q: Cell[] = [{ c, r }];
    while (q.length) {
      const k = q.shift() as Cell;
      for (const m of around(k.c, k.r)) {
        const key = `${m.c},${m.r}`;
        if (groundOf(g, m.c, m.r) && !seen[key]) {
          seen[key] = 1;
          q.push(m);
        }
      }
    }
    return seen;
  }

  /* ---------- leaping the river on your unicorn ----------
     isRiver(c,r): is that tile river water. A leap goes straight across 1 to LEAP_TILES river tiles
     from land onto walkable land. Only river: the open sea is too wide. */
  type IsRiver = (c: number, r: number) => boolean;
  function leapFrom(g: Grid, isRiver: IsRiver, c: number, r: number, dc: number, dr: number) {
    if (!groundOf(g, c, r)) return null;
    for (let k = 1; k <= C.LEAP_TILES + 1; k++) {
      const cc = c + dc * k;
      const rr = r + dr * k;
      if (k > 1 && walkTile(g, cc, rr)) return { c: cc, r: rr, k };
      if (!isRiver(cc, rr)) return null;
    }
    return null;
  }
  // Riding: can you leap from (x,z) facing yaw (snapped to the grid)? You have to be right at the
  // water's edge. Returns where you land { x, z, c, r } or null.
  function leapAt(g: Grid, isRiver: IsRiver, x: number, z: number, yaw: number, rr: number) {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    let dc = 0;
    let dr = 0;
    if (Math.abs(dx) > Math.abs(dz)) dc = dx > 0 ? 1 : -1;
    else dr = dz > 0 ? 1 : -1;
    if (canStand(g, x + dc * (rr + 0.45), z + dr * (rr + 0.45), rr)) return null; // not at the edge yet
    const k = cellAt(g, x, z);
    const to = leapFrom(g, isRiver, k.c, k.r, dc, dr);
    if (!to) return null;
    const p = center(g, to.c, to.r);
    let lx = dc ? p.x : x;
    let lz = dr ? p.z : z;
    if (dc) lz = Math.max(p.z - 0.5, Math.min(p.z + 0.5, z));
    else lx = Math.max(p.x - 0.5, Math.min(p.x + 0.5, x));
    if (!canStand(g, lx, lz, rr)) {
      lx = p.x;
      lz = p.z;
      if (!canStand(g, lx, lz, rr)) return null;
    }
    return { x: lx, z: lz, c: to.c, r: to.r };
  }
  // Your unicorn's way to you: tile steps on land, plus leaps over the river. Consecutive tiles more
  // than one step apart are leaps. If the goal tile is blocked, the way ends beside it.
  function uniPath(g: Grid, isRiver: IsRiver, from: Cell, to: Cell): Cell[] | null {
    return search(g, from, to, (n) =>
      DIRS.map(([dc, dr]) => {
        const c = n.c + dc;
        const r = n.r + dr;
        if (walkTile(g, c, r)) return { c, r };
        if (isRiver(c, r)) {
          const leap = leapFrom(g, isRiver, n.c, n.r, dc, dr);
          if (leap) return { c: leap.c, r: leap.r };
        }
        return null;
      }),
    );
  }

  /* ---------- your unicorn's name ---------- */
  // Letters, numbers, spaces, ' and - only; tidy spaces; at most NAME_MAX. Empty gives ''.
  function cleanName(s: unknown): string {
    const t = (typeof s === 'string' ? s : typeof s === 'number' ? String(s) : '')
      .replace(/[^\p{L}\p{N} '-]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    return Array.from(t).slice(0, C.NAME_MAX).join('').trim();
  }

  /* ---------- the swing (shared by axe and pickaxe) ---------- */
  // Press to start a swing; pressing again during it queues the next one. No timing game: every hit counts the same.
  const newSwing = (): Swing => ({ on: false, t: 0, hit: false, queued: false });
  function begin(s: Swing): void {
    s.on = true;
    s.t = 0;
    s.hit = false;
    s.queued = false;
  }
  function press(s: Swing): 'start' | 'queued' {
    if (!s.on) {
      begin(s);
      return 'start';
    }
    s.queued = true;
    return 'queued';
  }
  function step(s: Swing, dt: number): SwingEvent[] {
    const ev: SwingEvent[] = [];
    if (!s.on) return ev;
    s.t += dt;
    if (!s.hit && s.t >= C.IMPACT) {
      s.hit = true;
      ev.push('impact');
    }
    if (s.t >= C.SWING) {
      const q = s.queued;
      s.on = false;
      ev.push('end');
      if (q) {
        begin(s);
        ev.push('restart');
      }
    }
    return ev;
  }
  function cancelQueue(s: Swing): void {
    s.queued = false;
  }

  /* ---------- trees ---------- */
  const newTree = (): Tree => ({ state: 'up', hits: 0, timer: 0 });
  // how far along a job is, 0 on the first hit to 1 on the last (sounds climb as you go)
  const hitProg = (done: number, need: number): number =>
    need > 1 ? Math.max(0, Math.min(1, (done - 1) / (need - 1))) : 1;
  // need = hits this axe takes to fell a tree (axeHits)
  function hitTree(tr: Tree, need?: number): 'none' | 'fell' | 'hit' {
    if (tr.state !== 'up') return 'none';
    tr.hits++;
    if (tr.hits >= (need || C.HITS)) {
      tr.state = 'falling';
      return 'fell';
    }
    return 'hit';
  }
  const logsOf = (): number => C.LOGS;
  function felled(tr: Tree): void {
    tr.state = 'down';
    tr.timer = C.REGROW;
  }
  function tickTree(tr: Tree, dt: number, blocked: boolean): boolean {
    if (tr.state !== 'down') return false;
    tr.timer -= dt;
    if (tr.timer <= 0 && !blocked) {
      tr.state = 'up';
      tr.hits = 0;
      return true;
    }
    return false;
  }

  /* ---------- rocks and the day ---------- */
  // Each hit gives one stone (or crystal from a pink rock). A rock is spent until the next day.
  function newRock(kind?: Rock['kind']): Rock {
    const m = kind === 'crystal' ? C.CRYSTAL_HITS : C.ROCK_HITS;
    return { kind: kind ?? 'stone', max: m, left: m };
  }
  function hitRock(rk: Rock) {
    if (rk.left <= 0) return null;
    rk.left--;
    return { item: rk.kind === 'crystal' ? 'crystal' : 'stone', n: 1, spent: rk.left === 0 };
  }
  function refillRock(rk: Rock): boolean {
    const was = rk.left < rk.max;
    rk.left = rk.max;
    return was;
  }
  const newClock = (): Clock => ({ day: 1, t: 0 });
  function tickClock(k: Clock, dt: number): number {
    k.t += dt;
    let n = 0;
    while (k.t >= C.DAY) {
      k.t -= C.DAY;
      k.day++;
      n++;
    }
    return n;
  }
  const isNight = (k: Clock): boolean => k.t >= C.SUN;
  // Sleep through the night: jump to the next sunrise. Only once it's dark. Returns true if you slept.
  function sleep(k: Clock): boolean {
    if (!isNight(k)) return false;
    k.t = 0;
    k.day++;
    return true;
  }
  /* The sky, all on the game clock (never the real one).
     night: is it night; u: 0..1 across the sun's (or the moon's) trip; up: 0..1 how high it is;
     day: 0..1 daylight in the air: half-light right at sunrise and sunset, easing over C.FADE either side,
       so a game that starts at dawn isn't pitch dark; sun: 0..1 strength of the sunbeam (0 with the sun on the horizon);
     moon: 0..1 moonlight (fades in and out the same way); warm: 0..1 how golden the sunlight is (low sun is warm). */
  function sky(k: Clock): Sky {
    const t = k.t;
    const sm = (x: number): number => {
      const v = Math.max(0, Math.min(1, x));
      return v * v * (3 - 2 * v);
    };
    if (t < C.SUN) {
      const u = t / C.SUN;
      const up = Math.sin(Math.PI * u);
      const edge = Math.min(t, C.SUN - t);
      return {
        night: false,
        u,
        up,
        day: sm(0.5 + edge / C.FADE),
        sun: sm(edge / C.FADE),
        moon: 0,
        warm: 1 - sm((up - 0.12) / 0.4),
      };
    }
    const n = C.DAY - C.SUN;
    const v = (t - C.SUN) / n;
    const e2 = Math.min(t - C.SUN, C.DAY - t);
    return {
      night: true,
      u: v,
      up: Math.sin(Math.PI * v),
      day: sm(0.5 - e2 / C.FADE),
      sun: 0,
      moon: sm(e2 / (C.FADE * 0.7)),
      warm: 0,
    };
  }
  // Where the light comes from: rises in the east (+x), crosses the south (+z, behind the camera, so the
  // side of things you see is lit), sets in the west (-x). Shadows fall the other way and swing round with it.
  function lightDir(u: number) {
    const az = Math.PI * u;
    const el = ((18 + 52 * Math.sin(Math.PI * u)) * Math.PI) / 180;
    const hx = Math.cos(az);
    const hz = 0.35 + Math.sin(az) * 0.75;
    const hl = Math.hypot(hx, hz);
    return { x: (Math.cos(el) * hx) / hl, y: Math.sin(el), z: (Math.cos(el) * hz) / hl };
  }
  const rng = dayRng;
  // Pick today's rock tiles on a mining island: stone ground, all four neighbours ground, spaced from every blocker,
  // away from the tiles in `keep` (dock and landing). The same day always gives the same layout.
  function rockSpots(g: Grid, day: number, n: number, pink: number, keep?: readonly Cell[]) {
    const rand = rng(day * C.ROCK_SEED[0] + C.ROCK_SEED[1]);
    const cand: Cell[] = [];
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++) {
        if (groundOf(g, c, r) !== 'stone' || isSolid(g, c, r)) continue;
        if (around(c, r).some((k) => !groundOf(g, k.c, k.r))) continue;
        const near = (keep ?? []).some((k) => Math.abs(k.c - c) <= 1 && Math.abs(k.r - r) <= 2);
        if (!near) cand.push({ c, r });
      }
    const mixed = shuffled(cand, rand);
    const out: (Cell & { kind: Rock['kind'] })[] = [];
    for (const k of mixed) {
      if (out.length >= n) break;
      if (!spaced(g, k.c, k.r)) continue;
      if (out.some((o) => Math.abs(o.c - k.c) <= 1 && Math.abs(o.r - k.r) <= 1)) continue;
      out.push({ c: k.c, r: k.r, kind: out.length < pink ? 'crystal' : 'stone' });
    }
    return out;
  }

  /* ---------- tools, the catalog and crafting ---------- */
  // open: quest recipes showing right now (the Emperor's throne shows while he's asking for it)
  function recipesIn(cat: string, open?: readonly string[]): string[] {
    const last = 'home';
    return RECIPES.concat(
      (open ?? []).filter((id) => id in CATALOG && !RECIPES.includes(id)),
    ).filter((id) => {
      let c = CATALOG[id]?.cat ?? last;
      if (!CATS.some((k) => k.id === c)) c = last;
      return c === cat;
    });
  }

  /* ---------- items, stacks and slots ---------- */
  function capOf(id: string): number {
    const it = ITEMS[id];
    if (!it) return data.items.unknownCap;
    return it.cap ?? (it.tier ? TIER[it.tier] : undefined) ?? data.items.unknownCap;
  }
  const nameOf = (id: string): string => ITEMS[id]?.name ?? CATALOG[id]?.name ?? id;
  const newSlots = (n: number): Slots => Array.from({ length: n }, () => null);
  const cloneSlots = (sl: readonly Slot[]): Slots =>
    sl.map((q) => (q ? { id: q.id, n: q.n } : null));
  const slotsEmpty = (sl: readonly Slot[]): boolean => sl.every((q) => !q);
  function countOf(sl: readonly Slot[], id: string): number {
    let n = 0;
    for (const q of sl) if (q && q.id === id) n += q.n;
    return n;
  }
  // How many more of `id` would fit?
  function roomFor(sl: readonly Slot[], id: string): number {
    const cap = capOf(id);
    let n = 0;
    for (const q of sl) n += !q ? cap : q.id === id ? cap - q.n : 0;
    return n;
  }
  // Put n in: top up stacks of the same item first, then fill empty slots left to right.
  // Returns how many didn't fit. `touched` (optional) collects the slot numbers that changed.
  function addTo(sl: Slots, id: string, n: number, touched?: number[]): number {
    const cap = capOf(id);
    let left = n;
    for (let i = 0; i < sl.length && left > 0; i++) {
      const q = sl[i];
      if (q && q.id === id && q.n < cap) {
        const k = Math.min(left, cap - q.n);
        q.n += k;
        left -= k;
        touched?.push(i);
      }
    }
    for (let i = 0; i < sl.length && left > 0; i++) {
      if (!sl[i]) {
        const k = Math.min(left, cap);
        sl[i] = { id, n: k };
        left -= k;
        touched?.push(i);
      }
    }
    return left;
  }
  // Take n out, from the last stack first. False, with nothing taken, if there aren't n.
  function takeFrom(sl: Slots, id: string, n: number): boolean {
    if (countOf(sl, id) < n) return false;
    let left = n;
    for (let i = sl.length - 1; i >= 0 && left > 0; i--) {
      const q = sl[i];
      if (q && q.id === id) {
        const k = Math.min(left, q.n);
        q.n -= k;
        left -= k;
        if (!q.n) sl[i] = null;
      }
    }
    return true;
  }
  // Move the stack in slot i of `from` into `to`, as much as fits. Returns how many moved.
  function moveSlot(from: Slots, i: number, to: Slots): number {
    const q = from[i];
    if (!q) return 0;
    const left = addTo(to, q.id, q.n);
    const moved = q.n - left;
    if (left) q.n = left;
    else from[i] = null;
    return moved;
  }
  // Quick stack: put away everything in `from` that `to` already holds some of. Returns how many moved.
  function quickStack(from: Slots, to: Slots): number {
    let moved = 0;
    for (let i = 0; i < from.length; i++) {
      const q = from[i];
      if (q && countOf(to, q.id) > 0) moved += moveSlot(from, i, to);
    }
    return moved;
  }

  // kit.gear is a row of slots, one per gear entry, shaped like the bar ({ id, n } or null).
  // kit.wear lists what your unicorn wears. kit.dur: hits left on each piece of armor you own, by item id
  // (kept here, not on the stack, so moving it between bar, gear and chest never loses it).
  const newKit = (): Kit => ({
    gear: GEAR.map((g) => (g.id === 'axe' || g.id === 'pick' ? { id: g.id, n: 1 } : null)),
    wear: [],
    dur: {},
  });
  // A brand new island: you wash up with nothing at all, and your guide hands you your first tool.
  const bareKit = (): Kit => ({ gear: GEAR.map(() => null), wear: [], dur: {} });
  // Put a tool someone hands you straight into its gear slot. false if it isn't gear.
  function giveTool(kit: Kit, id: string): boolean {
    const g = gearIndex(gearOf(id));
    if (g < 0) return false;
    kit.gear[g] = { id, n: 1 };
    return true;
  }
  // From a save (checked against the save schema already): keep what fits the data.
  function kitFrom(old: SaveData['kit']): Kit {
    const k = newKit();
    if (!old) return k;
    for (const id of old.wear)
      if (CATALOG[id]?.kind === 'wear' && !k.wear.includes(id)) k.wear.push(id);
    for (const [id, d] of Object.entries(old.dur)) {
      const max = ITEMS[id]?.dur;
      if (max) k.dur[id] = Math.max(0, Math.min(max, Math.round(d)));
    }
    if (old.gear.length) {
      k.gear = GEAR.map((s, i) => {
        const q = old.gear[i];
        return q && gearOf(q.id) === s.id ? { id: q.id, n: 1 } : null;
      });
    }
    return k;
  }
  // which gear slot an item goes in ('axe' | 'pick' | 'weapon' | 'armor' | null)
  const gearOf = (id: string): string | null => ITEMS[id]?.gear ?? null;
  const gearIndex = (slot: string | null): number => GEAR.findIndex((g) => g.id === slot);
  const fitsGear = (i: number, id: string): boolean => !!GEAR[i] && gearOf(id) === GEAR[i].id;
  function equipped(kit: Kit | null | undefined, slot: string): string | null {
    const q = kit?.gear[gearIndex(slot)];
    return q ? q.id : null;
  }
  // tree -> 'axe'
  const slotFor = (kind: string): string | null => GEAR.find((g) => g.on === kind)?.id ?? null;
  // 0: no axe on, so no chopping
  function axeHits(kit: Kit): number {
    const id = equipped(kit, 'axe');
    return id ? (ITEMS[id]?.hits ?? C.HITS) : 0;
  }
  // paws do 1
  function weaponDmg(kit: Kit): number {
    const id = equipped(kit, 'weapon');
    return id ? (ITEMS[id]?.dmg ?? 1) : 1;
  }
  const owns = (sl: readonly Slot[], kit: Kit, id: string): boolean =>
    countOf(sl, id) > 0 || countOf(kit.gear, id) > 0 || kit.wear.includes(id);
  const wears = (kit: Kit | null | undefined, id: string): boolean =>
    !!kit && kit.wear.includes(id);
  // Put on the item in bar slot i: it swaps with whatever was in its gear slot. 'ok' | 'none' | 'not-gear'
  function equip(sl: Slots, i: number, kit: Kit): 'ok' | 'none' | 'not-gear' {
    const q = sl[i];
    if (!q) return 'none';
    const g = gearIndex(gearOf(q.id));
    if (g < 0) return 'not-gear';
    sl[i] = kit.gear[g] ?? null;
    kit.gear[g] = { id: q.id, n: 1 };
    return 'ok';
  }
  // Take off gear slot g into the bar. 'ok' | 'none' | 'full'
  function unequip(sl: Slots, g: number, kit: Kit): 'ok' | 'none' | 'full' {
    const q = kit.gear[g];
    if (!q) return 'none';
    if (addTo(sl, q.id, 1)) return 'full';
    kit.gear[g] = null;
    return 'ok';
  }
  function shortOf(
    sl: readonly Slot[],
    cost: Readonly<Record<string, number>>,
  ): Record<string, number> | null {
    const out: Record<string, number> = {};
    let any = false;
    for (const [k, need] of Object.entries(cost)) {
      const n = need - countOf(sl, k);
      if (n > 0) {
        out[k] = n;
        any = true;
      }
    }
    return any ? out : null;
  }
  type CraftWhy = 'ok' | 'owned' | 'short' | 'full' | 'unknown';
  // A new tool goes straight into its gear slot. The one it replaces is built into it (the sturdy axe is
  // your old axe made better), so spare tools never clutter your bar.
  function craftCheck(sl: Slots, kit: Kit, id: string): CraftWhy {
    const it = CATALOG[id];
    if (!it) return 'unknown';
    if ((it.kind === 'tool' || it.kind === 'wear') && owns(sl, kit, id)) return 'owned';
    if (it.kind === 'gift' && countOf(sl, id) > 0) return 'owned';
    if (shortOf(sl, it.cost)) return 'short';
    if (it.kind !== 'tool' && it.kind !== 'wear') {
      const t = cloneSlots(sl);
      for (const [k, n] of Object.entries(it.cost)) takeFrom(t, k, n);
      if (addTo(t, id, 1)) return 'full';
    }
    return 'ok';
  }
  function craft(sl: Slots, kit: Kit, id: string): CraftWhy {
    const why = craftCheck(sl, kit, id);
    const it = CATALOG[id];
    if (why !== 'ok' || !it) return why;
    for (const [k, n] of Object.entries(it.cost)) takeFrom(sl, k, n);
    if (it.kind === 'tool') {
      kit.gear[gearIndex(gearOf(id))] = { id, n: 1 };
      const dur = ITEMS[id]?.dur;
      if (dur) kit.dur[id] = dur;
    } else if (it.kind === 'wear') kit.wear.push(id);
    else addTo(sl, id, 1);
    return 'ok';
  }

  /* ---------- armor, wear and fixing ----------
     Armor sits in its own gear slot and is always on. Each hit that lands takes `block` hearts off (never below
     MIN_HIT) and uses up one of its `dur` hits. At none left it's cracked: it still shows, but blocks nothing
     until you fix it at the workbench (catalog[id].fix is the cost; fixing fills it back up). */
  const durMax = (id: string): number => ITEMS[id]?.dur ?? 0;
  function durOf(kit: Kit | null | undefined, id: string): number {
    if (!durMax(id)) return 0;
    return kit?.dur[id] ?? durMax(id);
  }
  const armorOn = (kit: Kit): string | null => equipped(kit, 'armor');
  const cracked = (kit: Kit, id: string): boolean => !!durMax(id) && durOf(kit, id) <= 0;
  // A hit of n hearts against what you're wearing. Uses up armor. { n: hearts you take, blocked, id, left, broke, low }
  function armorHit(kit: Kit, n: number) {
    const id = armorOn(kit);
    const block = id ? ITEMS[id]?.block : undefined;
    const out = { n, blocked: 0, id, left: 0, broke: false, low: false };
    if (!id || !block) return out;
    const d = durOf(kit, id);
    out.left = d;
    if (d <= 0) return out;
    out.n = Math.max(Math.min(n, C.MIN_HIT), n - block);
    out.blocked = n - out.n;
    kit.dur[id] = out.left = d - 1;
    out.broke = out.left === 0;
    out.low = out.left === C.ARMOR_LOW;
    return out;
  }
  // 'ok' | 'fine' (not worn down) | 'short' | 'none' (you don't have it, or it can't be fixed)
  function fixCheck(sl: Slots, kit: Kit, id: string): 'ok' | 'fine' | 'short' | 'none' {
    const fixCost = CATALOG[id]?.fix;
    if (!fixCost || !owns(sl, kit, id)) return 'none';
    if (durOf(kit, id) >= durMax(id)) return 'fine';
    return shortOf(sl, fixCost) ? 'short' : 'ok';
  }
  function fix(sl: Slots, kit: Kit, id: string): 'ok' | 'fine' | 'short' | 'none' {
    const why = fixCheck(sl, kit, id);
    const fixCost = CATALOG[id]?.fix;
    if (why !== 'ok' || !fixCost) return why;
    for (const [k, n] of Object.entries(fixCost)) takeFrom(sl, k, n);
    kit.dur[id] = durMax(id);
    return 'ok';
  }
  // How much a creature takes off you, naked. roll: 0..1 (a big hit when it's under hurts.big.chance)
  function hitHearts(def: Creature, roll: number): number {
    const h = def.hurts;
    if (h.big && roll < h.big.chance) return h.big.hearts;
    return h.hearts;
  }
  // "half a heart", "1 heart", "1½ hearts"
  function heartsText(n: number): string {
    const w = Math.floor(n);
    const half = n - w >= 0.25;
    if (!w) return half ? 'half a heart' : '0 hearts';
    return `${w}${half ? '½' : ''}${w === 1 && !half ? ' heart' : ' hearts'}`;
  }

  /* ---------- sockets ---------- */
  function fitList(rig: string, ids?: readonly string[]) {
    const have = SOCKETS[rig] ?? [];
    const used = new Set<string>();
    const out: { socket: string; piece: string; item: string }[] = [];
    for (const id of ids ?? []) {
      const f = ITEMS[id]?.fit;
      if (!f) continue;
      for (const [s, piece] of Object.entries(f)) {
        if (have.includes(s) && !used.has(s)) {
          used.add(s);
          out.push({ socket: s, piece, item: id });
        }
      }
    }
    return out;
  }

  /* ---------- the campfire: flint, cooking, eating ----------
     Flint: every hit on any rock has a small chance; a flint is sure by FLINT_SURE hits without one.
     dry = hits since the last flint (kept by the game). */
  function flintRoll(dry: number, rand: Rand = Math.random): { flint: boolean; dry: number } {
    const d = (dry | 0) + 1;
    if (d >= C.FLINT_SURE || rand() < C.FLINT_CHANCE) return { flint: true, dry: 0 };
    return { flint: false, dry: d };
  }
  /* A fire ring (Brandon's design): built once from 3 wood and 5 stone, with its first logs in it. Lighting it
     uses up 1 flint. fuel = seconds of burning left: 3 logs burn one game day, then it goes out. Toss in 3 more
     logs while it burns and it keeps going, no new flint. Cooking only happens while it burns. */
  const newFire = (fuel?: number): Fire => ({ list: [], t: 0, fuel: fuel ?? 0, lit: false });
  function lightFire(sl: Slots, f: Fire): 'lit' | 'already' | 'nofuel' | 'noflint' {
    if (f.lit) return 'already';
    if (f.fuel <= 0) return 'nofuel';
    if (!takeFrom(sl, 'flint', 1)) return 'noflint';
    f.lit = true;
    return 'lit';
  }
  // Add 3 logs: one more game day of burning. 'ok' | 'short' | 'full'
  function fuelFire(sl: Slots, f: Fire): 'ok' | 'short' | 'full' {
    if (f.fuel > C.BURN_MAX - C.BURN) return 'full';
    if (!takeFrom(sl, 'wood', C.FUEL_LOGS)) return 'short';
    f.fuel += C.BURN;
    return 'ok';
  }
  const cookSecs = (id: string | undefined): number =>
    id === undefined ? 0 : (COOK[id]?.secs ?? 0);
  // Returns the ids that finished cooking this step.
  function tickFire(fire: Fire, dt: number): string[] {
    const out: string[] = [];
    let left = dt;
    while (fire.list.length && left > 0) {
      const need = cookSecs(fire.list[0]);
      const s = Math.min(left, need - fire.t);
      fire.t += s;
      left -= s;
      if (fire.t >= need - 1e-9) {
        const done = fire.list.shift();
        if (done !== undefined) out.push(done);
        fire.t = 0;
      } else break;
    }
    if (!fire.list.length) fire.t = 0;
    return out;
  }
  // Burn for dt (game seconds): cooks while lit. Returns { done: [ids cooked], out: true if it just went out }.
  function burnFire(f: Fire, dt: number): { done: string[]; out: boolean } {
    if (!f.lit || dt <= 0) return { done: [], out: false };
    const s = Math.min(dt, f.fuel);
    const done = tickFire(f, s);
    f.fuel = Math.max(0, f.fuel - s);
    if (f.fuel <= 1e-9) {
      f.fuel = 0;
      f.lit = false;
      return { done, out: true };
    }
    return { done, out: false };
  }
  // 'ok' | 'cold' (light it first) | 'short' (not enough to cook it) | 'busy' (the fire is full) | 'unknown'
  function cookCheck(
    sl: Slots,
    fire: Fire | null,
    id: string,
  ): 'ok' | 'cold' | 'short' | 'busy' | 'unknown' {
    const it = COOK[id];
    if (!it) return 'unknown';
    if (fire && !fire.lit) return 'cold';
    if (fire && fire.list.length >= C.COOK_MAX) return 'busy';
    return shortOf(sl, it.from) ? 'short' : 'ok';
  }
  // Take what it needs and put it on the fire. It cooks in turn, one thing at a time.
  function startCook(
    sl: Slots,
    fire: Fire,
    id: string,
  ): 'ok' | 'cold' | 'short' | 'busy' | 'unknown' {
    const why = cookCheck(sl, fire, id);
    const it = COOK[id];
    if (why !== 'ok' || !it) return why;
    for (const [k, n] of Object.entries(it.from)) takeFrom(sl, k, n);
    fire.list.push(id);
    return 'ok';
  }
  // how far along the thing on the fire is, 0..1
  function cookProg(fire: Fire): number {
    const secs = fire.list.length ? cookSecs(fire.list[0]) : 0;
    return secs ? Math.min(1, fire.t / secs) : 0;
  }
  // From a save (checked against the save schema already).
  function fireFrom(d: NonNullable<SaveData['placed']>[number]['cook']): Fire {
    const f = newFire(0);
    if (!d) return f;
    for (const id of d.list) if (id in COOK && f.list.length < C.COOK_MAX) f.list.push(id);
    f.fuel = d.fuel > 0 ? Math.min(C.BURN_MAX, d.fuel) : 0;
    f.lit = d.lit && f.fuel > 0;
    f.t = f.list.length && d.t > 0 ? Math.min(d.t, cookSecs(f.list[0])) : 0;
    return f;
  }
  const fireSave = (f: Fire) => ({
    list: f.list.slice(),
    fuel: Math.round(f.fuel * 10) / 10,
    lit: f.lit,
    t: Math.round(f.t * 100) / 100,
  });
  const foodOf = (id: string) => ITEMS[id]?.eat ?? null;
  type EatResult =
    | { r: 'heal'; n: number }
    | { r: 'buff'; k: string; secs: number }
    | { r: 'full' | 'nouni' | 'maxed' | 'none' | 'not-food' };
  /* Eat (or drink) the stack in slot i. st = { h: health, buffs: { gallop: secs }, uni: met your unicorn? } */
  function eat(
    sl: Slots,
    i: number,
    st: { h: Health; buffs: Record<string, number>; uni: boolean },
  ): EatResult {
    const q = sl[i];
    if (!q) return { r: 'none' };
    const e = foodOf(q.id);
    if (!e) return { r: 'not-food' };
    let out: EatResult;
    if (e.heal) {
      if (st.h.hp >= st.h.max) return { r: 'full' };
      const n = Math.min(e.heal, st.h.max - st.h.hp);
      st.h.hp += n;
      st.h.heal = 0;
      out = { r: 'heal', n };
    } else if (e.buff) {
      if (!st.uni) return { r: 'nouni' };
      const left = st.buffs[e.buff] ?? 0;
      if (left > C.TEA_MAX - 1) return { r: 'maxed' };
      const secs = Math.min(C.TEA_MAX, left + (e.secs ?? 0));
      st.buffs[e.buff] = secs;
      out = { r: 'buff', k: e.buff, secs };
    } else return { r: 'not-food' };
    q.n--;
    if (!q.n) sl[i] = null;
    return out;
  }
  // Count timed boosts down. Returns the ones that just ran out.
  function tickBuffs(b: Record<string, number>, dt: number): string[] {
    const out: string[] = [];
    for (const [k, v] of Object.entries(b)) {
      if (v <= 0) continue;
      b[k] = Math.max(0, v - dt);
      if (!b[k]) out.push(k);
    }
    return out;
  }
  const rideSpeed = (b?: Record<string, number>): number =>
    C.RIDE * ((b?.['gallop'] ?? 0) > 0 ? C.TEA_FAST : 1);

  /* ---------- drag and drop between any two rows of slots ----------
     Drop the stack in A[i] on B[j]: the same item tops up (whatever doesn't fit stays behind), an empty slot
     takes it, anything else swaps places. okB(id) / okA(id) say what each slot may hold (gear slots only take
     their own kind of tool). */
  function dropOn(
    A: Slots,
    i: number,
    B: Slots,
    j: number,
    okB?: ((id: string) => boolean) | null,
    okA?: ((id: string) => boolean) | null,
  ): 'merge' | 'move' | 'swap' | 'same' | 'none' | 'no' {
    if (A === B && i === j) return 'same';
    const a = A[i];
    const b = B[j] ?? null;
    if (!a) return 'none';
    if (okB && !okB(a.id)) return 'no';
    if (b && b.id === a.id) {
      const k = Math.min(a.n, capOf(a.id) - b.n);
      if (k > 0) {
        b.n += k;
        a.n -= k;
        if (!a.n) A[i] = null;
        return 'merge';
      }
    }
    if (b && okA && !okA(b.id)) return 'no';
    A[i] = b;
    B[j] = a;
    return b ? 'swap' : 'move';
  }

  /* ---------- hearts ----------
     A pinch takes a heart. Hearts come back on their own once you're away from cross crabs, and all of them
     when you sleep. At none you faint and wake at home, with a little of each stack left where you fell. */
  const newHealth = (): Health => ({ hp: C.HEARTS, max: C.HEARTS, safe: 0, calm: 0, heal: 0 });
  // 'hurt' | 'ko' | 'safe' (just hit, can't be hit again yet)
  function hurt(h: Health, n?: number): 'hurt' | 'ko' | 'safe' {
    if (h.hp <= 0 || h.safe > 0) return 'safe';
    h.hp = Math.max(0, Math.round((h.hp - (n || 1)) * 2) / 2); // in half hearts
    h.safe = C.SAFE;
    h.calm = 0;
    h.heal = 0;
    return h.hp ? 'hurt' : 'ko';
  }
  // threat: is a crab cross with you right now. Returns true when a heart came back.
  function tickHealth(h: Health, dt: number, threat: boolean): boolean {
    h.safe = Math.max(0, h.safe - dt);
    if (threat || h.hp <= 0) {
      h.calm = 0;
      h.heal = 0;
      return false;
    }
    h.calm += dt;
    if (h.hp >= h.max || h.calm < C.HEAL_WAIT) {
      h.heal = 0;
      return false;
    }
    h.heal += dt;
    if (h.heal >= C.HEAL_EVERY) {
      h.heal -= C.HEAL_EVERY;
      h.hp = Math.min(h.max, h.hp + 1);
      return true;
    }
    return false;
  }
  function healAll(h: Health): void {
    h.hp = h.max;
    h.safe = 0;
    h.heal = 0;
  }
  // What stays behind when you faint: a share of each stack, never gear or a single thing. Takes it out of sl.
  function koLoss(sl: Slots): Stack[] {
    const out: Stack[] = [];
    for (let i = 0; i < sl.length; i++) {
      const q = sl[i];
      if (!q || gearOf(q.id)) continue;
      const n = Math.min(C.KO_MOST, Math.floor(q.n * C.KO_SHARE));
      if (n <= 0) continue;
      q.n -= n;
      out.push({ id: q.id, n });
      if (!q.n) sl[i] = null;
    }
    return out;
  }
  const placeable = (id: string): boolean => CATALOG[id]?.kind === 'place';

  /* ---------- the creature list (data/creatures.ts) ---------- */
  const creature = (id: string): Creature | null => CREATURES[id] ?? null;
  // how many are out right now: a number, or [lo, hi] picked by the game day (never the real one)
  function mobCount(def: Creature, day: number, night: boolean): number {
    const n = night ? def.count.night : def.count.day;
    if (typeof n === 'number') return n;
    const r = rng(day * (def.count.seed || 4111) + (def.count.salt || 7));
    r();
    r();
    return n[1] - Math.floor(r() * (n[1] - n[0] + 1)); // r < 1/2 picks the high count (as toy 12 did)
  }
  type Mood = 'calm' | 'warn' | 'angry' | 'charge';
  // how it feels about you, from how many tiles away you are (and how it felt a moment ago)
  //  warn:   'calm' -> 'warn' within `warn` tiles -> 'angry' within `angry` (Clacker)
  //  charge: 'calm' -> 'charge' within `see`; once after you, it only gives up past `lose` (Bogdog)
  function mobMood(def: Creature, tiles: number, was?: Mood | null): Mood {
    const m = def.mood;
    if (m.type === 'charge') {
      if (was && was !== 'calm') return tiles <= m.lose ? 'charge' : 'calm';
      return tiles <= m.see ? 'charge' : 'calm';
    }
    return tiles <= m.angry ? 'angry' : tiles <= m.warn ? 'warn' : 'calm';
  }
  const newMob = (def: Creature): Mob => ({ hp: def.hp, back: 0 });
  // dmg: how hard you bonk (weaponDmg: paws 1, claw gloves 2). 'hit' | 'down' | 'none'
  function hitMob(def: Creature, s: Mob, dmg?: number): 'hit' | 'down' | 'none' {
    if (s.hp <= 0) return 'none';
    s.hp = Math.max(0, s.hp - (dmg || 1));
    if (s.hp <= 0) {
      s.back = def.back;
      return 'down';
    }
    return 'hit';
  }
  // a beaten one is replaced by a new one a while later: true when it's ready
  function tickMobBack(def: Creature, s: Mob, dt: number): boolean {
    if (s.hp > 0) return false;
    s.back -= dt;
    if (s.back <= 0) {
      s.hp = def.hp;
      return true;
    }
    return false;
  }
  // what it leaves, rule by rule: { id } always; { id, chance } sometimes; { id, chance, or } one or the other
  function mobDrops(def: Creature, rand: Rand = Math.random): Stack[] {
    const out: Stack[] = [];
    for (const d of def.drops) {
      if (d.chance === undefined) out.push({ id: d.id, n: d.n ?? 1 });
      else if (d.or !== undefined) out.push({ id: rand() < d.chance ? d.id : d.or, n: d.n ?? 1 });
      else if (rand() < d.chance) out.push({ id: d.id, n: d.n ?? 1 });
    }
    return out;
  }
  // Tiles a crab may walk: land (not the dock) within `near` tiles of the sea, counting 4-way steps over land,
  // and more than `calm` tiles from every tile in `keep` (the dock).
  function beachTiles(g: Grid, near: number, keep: readonly Cell[] | undefined, calm: number) {
    const d: number[] = [];
    const q: Cell[] = [];
    for (let i = 0; i < g.w * g.h; i++) {
      d[i] = g.ground[i] ? -1 : 0;
      if (!g.ground[i]) q.push({ c: i % g.w, r: Math.floor(i / g.w) });
    }
    while (q.length) {
      const k = q.shift() as Cell;
      for (const m of around(k.c, k.r)) {
        if (!inGrid(g, m.c, m.r) || (d[m.r * g.w + m.c] ?? 0) >= 0) continue;
        d[m.r * g.w + m.c] = (d[k.r * g.w + k.c] ?? 0) + 1;
        q.push(m);
      }
    }
    const out: (Cell & { d: number })[] = [];
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++) {
        const t = groundOf(g, c, r);
        const dd = d[r * g.w + c] ?? 0;
        if (!t || t === 'dock' || dd < 1 || dd > near) continue;
        const far = (keep ?? []).every((k) => Math.abs(k.c - c) + Math.abs(k.r - r) > calm);
        if (far) out.push({ c, r, d: dd });
      }
    return out;
  }
  // Tiles a Bogdog may walk on a mining island: any land but the dock, more than `calm` tiles from the dock
  function bogTiles(g: Grid, keep: readonly Cell[] | undefined, calm: number): Cell[] {
    const out: Cell[] = [];
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++) {
        const t = groundOf(g, c, r);
        if (!t || t === 'dock') continue;
        const far = (keep ?? []).every((k) => Math.abs(k.c - c) + Math.abs(k.r - r) > calm);
        if (far) out.push({ c, r });
      }
    return out;
  }
  // the tiles it may walk on its island
  function mobTiles(def: Creature, g: Grid): Cell[] {
    const z = def.zone;
    const keep = g.marks['D'];
    return z.rule === 'beach'
      ? beachTiles(g, z.near ?? 0, keep, z.calm)
      : bogTiles(g, keep, z.calm);
  }
  function mobSay(def: Creature, kind: string, rand: Rand = Math.random): string {
    const says = def.says;
    if (!says) return '';
    const l = says[kind] ?? [bestiary.fallbackLine];
    return l[Math.floor(rand() * l.length) % l.length] ?? bestiary.fallbackLine;
  }
  /** A creature by id, for the old per-creature helpers below (the tests still call them). */
  function mustCreature(id: string): Creature {
    const def = CREATURES[id];
    if (!def) throw new Error(`No creature "${id}"`);
    return def;
  }
  const crabMood = (tiles: number) => mobMood(mustCreature('crab'), tiles);
  const newCrab = () => newMob(mustCreature('crab'));
  const hitCrab = (cr: Mob, dmg?: number) => hitMob(mustCreature('crab'), cr, dmg);
  const tickCrabBack = (cr: Mob, dt: number) => tickMobBack(mustCreature('crab'), cr, dt);
  const crabDrops = (rand?: Rand) => mobDrops(mustCreature('crab'), rand);
  const bogCount = (day: number, night: boolean) => mobCount(mustCreature('bog'), day, night);
  const bogMood = (tiles: number, was?: Mood | null) => mobMood(mustCreature('bog'), tiles, was);
  const newBog = () => newMob(mustCreature('bog'));
  const hitBog = (b: Mob, dmg?: number) => hitMob(mustCreature('bog'), b, dmg);
  const tickBogBack = (b: Mob, dt: number) => tickMobBack(mustCreature('bog'), b, dt);
  const bogDrops = (rand?: Rand) => mobDrops(mustCreature('bog'), rand);
  const bogSay = (kind: string, rand?: Rand) => mobSay(mustCreature('bog'), kind, rand);

  /* ---------- the bestiary ----------
     Saved as dex: { crab: { met, bonked, seen } }. met counts each one you've come close to (a new one after a
     poof counts again), bonked counts each one you beat, seen is false until you've looked at it in the bestiary. */
  const newDex = (): Dex => ({});
  const dexOf = (dex: Dex, id: string): DexEntry =>
    (dex[id] ??= { met: 0, bonked: 0, seen: false });
  const dexKnown = (dex: Dex, id: string): boolean =>
    !!dex[id] && (dex[id].met > 0 || dex[id].bonked > 0);
  // true the very first time you meet one of this kind
  function dexMeet(dex: Dex, id: string): boolean {
    const first = !dexKnown(dex, id);
    dexOf(dex, id).met++;
    return first;
  }
  function dexBonk(dex: Dex, id: string): void {
    const e = dexOf(dex, id);
    if (!e.met) e.met = 1;
    e.bonked++;
  }
  const dexNew = (dex: Dex): number =>
    CREATURE_IDS.filter((id) => dexKnown(dex, id) && !dex[id]?.seen).length;
  const dexCount = (dex: Dex): number => CREATURE_IDS.filter((id) => dexKnown(dex, id)).length;
  // From a save (checked against the save schema already).
  function dexFrom(d: SaveData['dex']): Dex {
    const out: Dex = {};
    for (const id of CREATURE_IDS) {
      const e = d?.[id];
      if (e) out[id] = { met: e.met, bonked: e.bonked, seen: e.seen };
    }
    return out;
  }
  function dexSave(dex: Dex): Dex {
    const o: Dex = {};
    for (const [k, e] of Object.entries(dex)) o[k] = { met: e.met, bonked: e.bonked, seen: e.seen };
    return o;
  }
  function oddsText(ch: number): string {
    if (ch >= bestiary.odds.always) return 'always';
    if (ch >= bestiary.odds.often) return 'often';
    return `about 1 in ${Math.round(1 / ch)}`;
  }
  // what it takes off you, naked ("1 heart, sometimes 1½")
  function hitsText(def: Creature): string {
    const h = def.hurts;
    const t = heartsText(h.hearts);
    return h.big ? `${t}, sometimes ${heartsText(h.big.hearts).replace(/ hearts?$/, '')}` : t;
  }
  // what the bestiary shows for one creature. An unmet one is a shadow with ???
  function dexView(dex: Dex, id: string) {
    const def = CREATURES[id];
    if (!def) return null;
    const e = dex[id] ?? { met: 0, bonked: 0 };
    if (!dexKnown(dex, id))
      return { id, known: false, ...bestiary.unknown, facts: [], met: 0, bonked: 0 };
    const nm = (x: string): string => ITEMS[x]?.name ?? x;
    const drops = def.drops.map((d) => {
      if (d.chance === undefined) return `${nm(d.id)} (always)`;
      if (d.or !== undefined) return `${nm(d.id)} (${oddsText(d.chance)}) or ${nm(d.or)}`;
      return `${nm(d.id)} (${oddsText(d.chance)})`;
    });
    const day = def.count.day;
    const night = def.count.night;
    const dayTxt = typeof day === 'number' ? String(day) : `${day[0]} or ${day[1]}`;
    const when =
      dayTxt === String(night) ? `${dayTxt}, day and night` : `${dayTxt} by day, ${night} at night`;
    return {
      id,
      known: true,
      name: def.name,
      what: def.what,
      desc: def.desc,
      met: e.met,
      bonked: e.bonked,
      facts: [
        { k: 'Lives', v: def.where },
        { k: 'How many', v: when },
        { k: 'Hits', v: hitsText(def) },
        { k: 'Drops', v: drops.join(', ') },
        { k: 'Tame', v: def.tame ? 'Yes' : 'Not yet' },
      ],
    };
  }

  /* ---------- each sunrise, a little is new on the home island ----------
     All from the game day (the same day always gives the same picks), never the real date.
     beach / open: candidate tiles; fits(c,r): can something go there right now; o: { finds, trees } counts so far.
     Returns shells to wash up, a sapling tile (or null) and a glimmer rock tile (or null). */
  function morning(
    day: number,
    beach: readonly Cell[] | null,
    open: readonly Cell[] | null,
    fits: ((c: number, r: number) => boolean) | null,
    o?: { finds?: number; trees?: number },
  ) {
    const rand = rng(day * C.MORNING_SEED[0] + C.MORNING_SEED[1]);
    const out: {
      shells: (Cell & { id: string })[];
      sapling: Cell | null;
      rare: Cell | null;
    } = { shells: [], sapling: null, rare: null };
    const used = new Set<string>();
    const free = (k: Cell): boolean => {
      if (used.has(`${k.c},${k.r}`) || (fits && !fits(k.c, k.r))) return false;
      for (let dc = -1; dc <= 1; dc++)
        for (let dr = -1; dr <= 1; dr++) used.add(`${k.c + dc},${k.r + dr}`);
      return true;
    };
    const room = Math.max(0, C.FINDS_MAX - (o?.finds ?? 0));
    const n = Math.min(room, C.FINDS_MIN + Math.floor(rand() * 2));
    const sb = shuffled(beach ?? [], rand);
    for (let i = 0; i < sb.length && out.shells.length < n; i++) {
      const k = sb[i] as Cell;
      if (free(k))
        out.shells.push({
          c: k.c,
          r: k.r,
          id: rand() < C.FIND_INTACT ? 'shellIntact' : 'shellCracked',
        });
    }
    const so = shuffled(open ?? [], rand);
    if ((o?.trees ?? 0) < C.EXTRA_TREES && rand() < C.SAPLING_CHANCE) {
      const k = so.find((x) => free(x));
      if (k) out.sapling = { c: k.c, r: k.r };
    }
    if (rand() < C.RARE_CHANCE) {
      for (let i = so.length - 1; i >= 0; i--) {
        const k = so[i] as Cell;
        if (free(k)) {
          out.rare = { c: k.c, r: k.r };
          break;
        }
      }
    }
    return out;
  }

  /* ---------- building on the tile grid ---------- */
  // The tile in front of a walker facing yaw (snapped to the four grid directions).
  function frontCell(g: Grid, x: number, z: number, yaw: number): Cell {
    const k = cellAt(g, x, z);
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    if (Math.abs(dx) > Math.abs(dz)) k.c += dx > 0 ? 1 : -1;
    else k.r += dz > 0 ? 1 : -1;
    return k;
  }
  // Can a block go on (c,r)? me = walker {x,z,rr}; goal = a tile that must stay reachable (the dock end);
  // keep = tiles to keep clear (the dock). Answers 'ok' or why not.
  function placeCheck(
    g: Grid,
    c: number,
    r: number,
    block: number,
    me: { x: number; z: number; rr?: number } | null,
    goal: Cell | null,
    keep?: readonly Cell[],
  ): 'ok' | 'water' | 'dock' | 'taken' | 'you' | 'trap' {
    const t = groundOf(g, c, r);
    if (!t) return 'water';
    if (t === 'dock') return 'dock';
    if ((keep ?? []).some((k) => Math.abs(k.c - c) <= 1 && Math.abs(k.r - r) <= 1)) return 'dock';
    if (isSolid(g, c, r)) return 'taken';
    const i = r * g.w + c;
    const was = g.solid[i] ?? 0;
    g.solid[i] = block || 1;
    let why: 'ok' | 'you' | 'trap' = 'ok';
    if (me && !canStand(g, me.x, me.z, me.rr)) why = 'you';
    else if (me && goal && !path(g, cellAt(g, me.x, me.z), goal)) why = 'trap';
    g.solid[i] = was;
    return why;
  }
  // Which of the four neighbours hold a fence? fenceAt(c,r) -> true/false
  const links = (c: number, r: number, fenceAt: (c: number, r: number) => unknown) => ({
    n: !!fenceAt(c, r - 1),
    s: !!fenceAt(c, r + 1),
    w: !!fenceAt(c - 1, r),
    e: !!fenceAt(c + 1, r),
  });

  /* ---------- small helpers ---------- */
  const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function angTo(a: number, b: number, k: number): number {
    const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + d * Math.min(1, k);
  }

  /* ---------- the phone: daily tasks and long goals, both paying Horseshoes ---------- */
  const round5 = (x: number): number => Math.max(5, Math.round(x / 5) * 5);
  function newQuests(): Quests {
    const q: Quests = { hs: 0, day: 1, dayDone: 0, tasks: [], counts: {}, stamps: {} };
    for (const e of EVENTS) q.counts[e] = 0;
    for (const g of GOALS) q.stamps[g.id] = 0;
    return q;
  }
  function taskText(t: Pick<Task, 'k' | 'need'>, u?: string): string {
    const say = TASK[t.k]?.say;
    if (!say) return t.k;
    return (t.need === 1 ? say.one : say.many)
      .replace('{n}', String(t.need))
      .replace('{u}', u || data.quests.unicornDefault);
  }
  const taskPay = (k: string, n: number): number => round5((TASK[k]?.per ?? 0) * n);
  // avail: kind -> the most of it you could do right now (0 = none), from the world. Kinds already on the phone
  // (and the one just collected) are skipped while there are others, so the five stay varied.
  function newTask(
    q: Quests,
    avail: Record<string, number>,
    rand: Rand = Math.random,
    skip?: string,
  ): Task {
    let can = TASKS.filter((t) => (avail[t.k] ?? 0) >= t.lo);
    const tree = TASK['tree'];
    if (!can.length && tree) can = [tree];
    const fresh = can.filter((t) => t.k !== skip && !q.tasks.some((x) => x.k === t.k));
    let pool = fresh.length ? fresh : can.filter((t) => t.k !== skip);
    if (!pool.length) pool = can;
    const T = pool[Math.floor(rand() * pool.length) % pool.length];
    if (!T) throw new Error('No task kinds in the data');
    const st = T.step ?? 1;
    let n = T.lo + st * Math.floor(rand() * ((T.hi - T.lo) / st + 1));
    n = Math.max(T.lo, Math.min(n, T.hi, Math.floor((avail[T.k] || T.lo) / st) * st));
    return { k: T.k, need: n, have: 0, pay: taskPay(T.k, n), done: false, x2: false };
  }
  function fillTasks(q: Quests, avail: Record<string, number>, rand?: Rand): Task[] {
    while (q.tasks.length < Q.TASKS) q.tasks.push(newTask(q, avail, rand));
    return q.tasks;
  }
  // a new game day: the double pay comes back
  function questDay(q: Quests, day: number): boolean {
    if (q.day === day) return false;
    q.day = day;
    q.dayDone = 0;
    return true;
  }
  const bonusLeft = (q: Quests): number => Math.max(0, Q.DOUBLE - q.dayDone);
  type Goal = (typeof GOALS)[number];
  function goalTier(q: Quests, g: Goal): number {
    const c = q.counts[g.ev] ?? 0;
    return g.at.filter((a) => c >= a).length;
  }
  type QuestNews = { type: 'task'; t: Task } | { type: 'goal'; g: Goal; tier: number };
  // something happened in the world: count it, move tasks along. Returns what just finished (for the UI to cheer)
  function questEvent(q: Quests, ev: string, amt = 1): QuestNews[] {
    if (!EVENTS.includes(ev) || !(amt > 0)) return [];
    const out: QuestNews[] = [];
    const before = new Map<string, number>();
    for (const g of GOALS) if (g.ev === ev) before.set(g.id, goalTier(q, g));
    q.counts[ev] = (q.counts[ev] ?? 0) + amt;
    for (const t of q.tasks) {
      if (t.done || t.k !== ev) continue;
      t.have = Math.min(t.need, t.have + amt);
      if (t.have >= t.need) {
        t.done = true;
        t.x2 = q.dayDone < Q.DOUBLE;
        q.dayDone++;
        out.push({ type: 'task', t });
      }
    }
    for (const g of GOALS) {
      if (g.ev !== ev) continue;
      const now = goalTier(q, g);
      for (let i = before.get(g.id) ?? 0; i < now; i++) out.push({ type: 'goal', g, tier: i + 1 });
    }
    return out;
  }
  function collectTask(q: Quests, i: number, avail: Record<string, number>, rand?: Rand) {
    const t = q.tasks[i];
    if (!t?.done) return null;
    const pay = t.pay * (t.x2 ? 2 : 1);
    q.hs += pay;
    q.tasks.splice(i, 1);
    q.tasks.splice(i, 0, newTask(q, avail, rand, t.k));
    return { pay, x2: t.x2, k: t.k };
  }
  // stamp one tier at a time
  function claimGoal(q: Quests, id: string): number {
    const g = GOALS.find((x) => x.id === id);
    if (!g) return 0;
    const s = q.stamps[id] ?? 0;
    if (s >= goalTier(q, g)) return 0;
    q.stamps[id] = s + 1;
    const pay = GOAL_PAY[s] ?? 0;
    q.hs += pay;
    return pay;
  }
  function readyCount(q: Quests): number {
    let n = q.tasks.filter((t) => t.done).length;
    for (const g of GOALS) n += Math.max(0, goalTier(q, g) - (q.stamps[g.id] ?? 0));
    return n;
  }
  // From a save (checked against the save schema already): keep what makes sense, drop the rest.
  function questsFrom(d: SaveData['quests']): Quests {
    const q = newQuests();
    if (!d) return q;
    q.hs = Math.floor(d.hs);
    q.day = Math.max(1, Math.floor(d.day));
    q.dayDone = Math.min(99, Math.floor(d.dayDone));
    for (const e of EVENTS) q.counts[e] = d.counts[e] ?? 0;
    for (const g of GOALS) q.stamps[g.id] = Math.min(d.stamps[g.id] ?? 0, goalTier(q, g));
    for (const t of d.tasks.slice(0, Q.TASKS)) {
      if (!TASK[t.k]) continue;
      const need = Math.floor(t.need);
      if (!(need > 0)) continue;
      const have = Math.min(need, t.have);
      q.tasks.push({
        k: t.k,
        need,
        have,
        pay: taskPay(t.k, need),
        done: have >= need,
        x2: have >= need && t.x2,
      });
    }
    return q;
  }
  function cloneQuests(q: Quests): Quests {
    const c = JSON.parse(JSON.stringify(q)) as Quests;
    c.counts['ride'] = Math.round((c.counts['ride'] ?? 0) * 10) / 10;
    for (const t of c.tasks) t.have = Math.round(t.have * 10) / 10;
    return c;
  }

  /* ---------- the castaway opening ----------
     A new island starts with you facedown on the beach. Your guide (the castaway marked `first`) gives you a
     first small job and then the phone. `{act}` in a line becomes "tap the axe" or "press Space". */
  function pickGuide(rand: Rand = Math.random): string {
    const i = Math.floor(rand() * GUIDE_IDS.length);
    return GUIDE_IDS[Math.max(0, Math.min(GUIDE_IDS.length - 1, i))] ?? 'owliver';
  }
  const guideLine = (s: string, touch: boolean): string =>
    s.replace('{act}', touch ? speech.actTouch : speech.actKeys);
  // Where a save stands in the opening. An empty save (a brand new island, or Start over) gets it.
  // Steps: 'wake' (facedown, then the guide says hello and hands you your axe), 'gear' (put it on), 'job'
  // (chop a tree), 'reward' (the phone), 'done'.
  function introFrom(d: SaveData | null | undefined, rand?: Rand): Intro {
    const o = d?.intro;
    if (!o) return { step: 'wake', guide: pickGuide(rand), phone: false };
    const g = o.guide in GUIDES ? o.guide : pickGuide(rand);
    const st =
      o.done || o.step === 'done'
        ? 'done'
        : o.step === 'gear' || o.step === 'job' || o.step === 'reward'
          ? o.step
          : 'wake';
    return { step: st, guide: g, phone: st === 'done' };
  }
  const introSave = (s: Intro) => ({ step: s.step, guide: s.guide, done: s.step === 'done' });

  /* ---------- castaways (data/castaways.ts) ---------- */
  function castLine(s: string, v?: { touch?: boolean; dir?: string }): string {
    return s
      .replace('{act}', v?.touch ? speech.actTouch : speech.actKeys)
      .replace('{dir}', v?.dir || speech.dirDefault);
  }
  // can this castaway turn up now? st: { phone, plaza (it's up), counts, here: [ids already on your island] }
  function castGate(
    id: string,
    st?: { phone?: boolean; plaza?: boolean; counts?: Record<string, number>; here?: string[] },
  ): boolean {
    const c = CASTAWAYS[id];
    if (!c) return false;
    if (c.first) return true;
    const g = c.gate ?? {};
    if (g.phone && !st?.phone) return false;
    if (g.plaza && !st?.plaza) return false;
    for (const [k, n] of Object.entries(g.counts ?? {}))
      if ((st?.counts?.[k] ?? 0) < n) return false;
    const here = st?.here ?? [];
    return (g.after ?? []).every((a) => here.includes(a));
  }
  // which castaway washes up next, if any: one at a time (the last one has to have moved in), random among
  // those whose gate is open. cast: the saved castaway states.
  function castNext(
    cast: Cast | null | undefined,
    st: Parameters<typeof castGate>[1],
    rand: Rand = Math.random,
  ): string | null {
    const all = cast ?? {};
    if (Object.values(all).some((s) => s.at !== 'home')) return null;
    const open = CAST_IDS.filter((k) => !CASTAWAYS[k]?.first && !all[k] && castGate(k, st));
    if (!open.length) return null;
    const i = Math.floor(rand() * open.length);
    return open[Math.max(0, Math.min(open.length - 1, i))] ?? null;
  }
  type LineKind = 'hello' | 'ask' | 'nudge' | 'thanks' | 'movedIn' | 'reward' | 'idle' | 'news';
  // a castaway's lines of one kind, plus crossover lines about others who have arrived
  function castLines(id: string, kind: LineKind, here?: readonly string[]): string[] {
    const c: Castaway | undefined = CASTAWAYS[id];
    if (!c) return [];
    const own = kind === 'news' ? [] : (c[kind] ?? []);
    let out = own.slice();
    for (const [o, extra] of Object.entries(c.cross ?? {})) {
      const more = extra[kind];
      if ((here ?? []).includes(o) && more) out = out.concat(more);
    }
    return out;
  }
  function castQuest(id: string) {
    const c = CASTAWAYS[id];
    const t = c?.friend?.tiers[0];
    return t?.quest ? (c?.quests?.[t.quest] ?? null) : null;
  }
  // where each castaway stands: 'beach' (just washed up, not met), 'quest' (met; their unlock quest is open),
  // 'home' (moved in: a hut on your island). fs: friendship tiers reached. spot: where they washed up.
  // hut: the tile their hut stands on. From a save (checked against the save schema already).
  function castFrom(d: SaveData['cast']): Cast {
    const out: Cast = {};
    for (const [id, o] of Object.entries(d ?? {})) {
      const def = CASTAWAYS[id];
      if (!def || def.first) continue;
      const s: CastState = { at: o.at, fs: Math.min(def.friend?.tiers.length ?? 0, o.fs) };
      if (o.spot) s.spot = { c: o.spot.c, r: o.spot.r };
      if (o.hut) s.hut = { c: o.hut.c, r: o.hut.r };
      if (o.at === 'home') s.fs = Math.max(1, s.fs);
      out[id] = s;
    }
    return out;
  }
  function castSave(cast: Cast): Cast {
    const o: Cast = {};
    for (const [id, s] of Object.entries(cast)) {
      const e: CastState = { at: s.at, fs: s.fs };
      if (s.spot) e.spot = { c: s.spot.c, r: s.spot.r };
      if (s.hut) e.hut = { c: s.hut.c, r: s.hut.r };
      o[id] = e;
    }
    return o;
  }
  const castHere = (cast?: Cast | null): string[] =>
    CAST_IDS.filter((k) => CASTAWAYS[k]?.first).concat(Object.keys(cast ?? {}));
  // quest recipes that are open right now (they show at the workbench only while someone's asking)
  function questRecipes(cast?: Cast | null): string[] {
    const out: string[] = [];
    for (const [id, s] of Object.entries(cast ?? {})) {
      if (s.at !== 'quest') continue;
      const q = castQuest(id);
      if (q?.recipe && !out.includes(q.recipe)) out.push(q.recipe);
    }
    return out;
  }

  return {
    C,
    MAPS: { ...maps, home: homeMap(HOME_SEED) },
    HOME_SEED,
    homeMap,
    wakeSpot,
    inWakeZone,
    newSeed,
    HEIGHT,
    joyVec,
    hitProg,
    makeGrid,
    groundOf,
    isSolid,
    setSolid,
    cellAt,
    center,
    groundAt,
    heightAt,
    canStand,
    move,
    walkTile,
    path,
    reachCount,
    openCount,
    spaced,
    landFrom,
    leapFrom,
    leapAt,
    uniPath,
    NAMES,
    cleanName,
    wears,
    newSwing,
    press,
    step,
    cancelQueue,
    newTree,
    hitTree,
    logsOf,
    felled,
    tickTree,
    GEAR,
    SOCKETS,
    fitList,
    durMax,
    durOf,
    armorOn,
    cracked,
    armorHit,
    fixCheck,
    fix,
    hitHearts,
    heartsText,
    hitsText,
    CATALOG,
    RECIPES,
    CATS,
    recipesIn,
    morning,
    isNight,
    sleep,
    sky,
    lightDir,
    newKit,
    bareKit,
    giveTool,
    kitFrom,
    axeHits,
    weaponDmg,
    gearOf,
    gearIndex,
    fitsGear,
    equipped,
    slotFor,
    equip,
    unequip,
    dropOn,
    newHealth,
    hurt,
    tickHealth,
    healAll,
    koLoss,
    shortOf,
    craftCheck,
    craft,
    placeable,
    TIER,
    ITEMS,
    capOf,
    nameOf,
    newSlots,
    cloneSlots,
    slotsEmpty,
    countOf,
    roomFor,
    addTo,
    takeFrom,
    moveSlot,
    quickStack,
    beachTiles,
    crabMood,
    newCrab,
    hitCrab,
    tickCrabBack,
    crabDrops,
    bogCount,
    bogMood,
    newBog,
    hitBog,
    tickBogBack,
    bogDrops,
    bogTiles,
    BOG_SAYS,
    bogSay,
    CREATURES,
    CREATURE_IDS,
    creature,
    mobCount,
    mobMood,
    newMob,
    hitMob,
    tickMobBack,
    mobDrops,
    mobTiles,
    mobSay,
    newDex,
    dexMeet,
    dexBonk,
    dexKnown,
    dexNew,
    dexCount,
    dexFrom,
    dexSave,
    dexView,
    oddsText,
    frontCell,
    placeCheck,
    links,
    newRock,
    hitRock,
    refillRock,
    newClock,
    tickClock,
    rng,
    rockSpots,
    ease,
    angTo,
    Q,
    TASKS,
    TASK,
    GOALS,
    GOAL_PAY,
    newQuests,
    taskText,
    newTask,
    fillTasks,
    questDay,
    flintRoll,
    COOK,
    COOKS,
    newFire,
    cookCheck,
    startCook,
    tickFire,
    cookProg,
    fireFrom,
    fireSave,
    lightFire,
    fuelFire,
    burnFire,
    foodOf,
    eat,
    tickBuffs,
    rideSpeed,
    bonusLeft,
    goalTier,
    questEvent,
    collectTask,
    claimGoal,
    readyCount,
    questsFrom,
    cloneQuests,
    GUIDES,
    GUIDE_IDS,
    pickGuide,
    guideLine,
    introFrom,
    introSave,
    GAITS,
    CASTAWAYS,
    CAST_IDS,
    castLine,
    castGate,
    castNext,
    castLines,
    castQuest,
    castFrom,
    castSave,
    castHere,
    questRecipes,
  };
}
