import { describe, expect, it } from 'vitest';
import { createRules } from '../src/core/rules';
import { loadGameData } from '../src/data';

const data = loadGameData();
const L = createRules(data);
const W = data.world.wild;
type Cell = { c: number; r: number };
const cheb = (a: Cell, b: Cell): number => Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));

describe('the home island lays out from its seed (Dec 21)', () => {
  const seeds = [1, 2, 3, 77, 1234, 99999, 2147483646];
  it('the same seed gives the same island; other seeds give other islands', () => {
    expect(L.homeMap(5)).toEqual(L.homeMap(5));
    expect(new Set(seeds.map((s) => L.homeMap(s).join('\n'))).size).toBe(seeds.length);
    expect(L.MAPS.home).toEqual(L.homeMap(L.HOME_SEED));
  });
  for (const seed of seeds)
    it(`seed ${String(seed)}: on the grid, nothing walled off, room round the start`, () => {
      const rows = L.homeMap(seed);
      const g = L.makeGrid(rows, 0, 0);
      const marks = (ch: string): Cell[] => g.marks[ch] ?? [];
      // only the wild marks change, and only on grass north of the river
      const tpl = data.world.maps.home;
      rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const ch = row.charAt(c);
          if (ch !== tpl[r]?.[c]) {
            expect(tpl[r]?.[c]).toBe('g');
            expect('TPRfSy').toContain(ch);
            expect(r).toBeLessThan(17);
          }
        }
      });
      const blockers = [
        ...marks('T'),
        ...marks('P'),
        ...marks('R'),
        ...marks('S'),
        ...marks('y'),
      ].filter((k) => k.r < 17);
      const start = marks('@')[0] as Cell;
      const bench = marks('W')[0] as Cell;
      const near = blockers.filter(
        (k) =>
          'TP'.includes(rows[k.r]?.[k.c] ?? '') &&
          cheb(k, start) >= W.nearStart[0] &&
          cheb(k, start) <= W.nearStart[1],
      );
      expect(near.length).toBeGreaterThanOrEqual(2);
      expect(blockers.length).toBeGreaterThanOrEqual(W.groves[0] * 2);
      // where you wash up has open ground round it (Brandon, Dec 21)
      const foot0 = L.landFrom(g, (marks('@')[0] as Cell).c, (marks('@')[0] as Cell).r);
      const wake = L.wakeSpot(g, (c, r) => !!foot0[`${String(c)},${String(r)}`]);
      expect(wake).not.toBeNull();
      expect(blockers.filter((k) => L.inWakeZone(wake, k))).toEqual([]);
      // just past it toward the camera: only low things, stumps, saplings and rocks (Brandon, Dec 24), enough
      // that it doesn't read as a free plaza spot
      const w = wake as Cell;
      const inFront = (k: Cell): boolean =>
        Math.abs(k.c - w.c) <= W.wake.side &&
        k.r - w.r > W.wake.toCamera &&
        k.r - w.r <= W.wake.toCamera + W.front.rows;
      const front = blockers.filter(inFront);
      expect(front.length).toBeGreaterThanOrEqual(W.front.fill[0]);
      expect(front.every((k) => 'SyR'.includes(rows[k.r]?.[k.c] ?? ''))).toBe(true);
      expect([...marks('S'), ...marks('y')].every(inFront)).toBe(true);
      for (const k of blockers) {
        expect(cheb(k, start)).toBeGreaterThan(W.clear);
        expect(cheb(k, bench)).toBeGreaterThan(W.clear);
        expect(marks('r').every((m) => cheb(k, m) > 2)).toBe(true); // the river bank stays open
        // never touching (the low things in front may touch each other)
        expect(
          blockers.filter((o) => o !== k && cheb(o, k) <= 1 && !(inFront(o) && inFront(k))),
        ).toEqual([]);
      }
      // every tile you could walk to before is still reachable, and so is the dock
      for (const k of [...blockers, bench]) L.setSolid(g, k.c, k.r, true);
      const foot = L.landFrom(g, start.c, start.r);
      const open = Object.keys(foot).filter((key) => {
        const [c, r] = key.split(',').map(Number) as [number, number];
        return !L.isSolid(g, c, r);
      }).length;
      expect(L.reachCount(g, start.c, start.r)).toBe(open);
      const moor = marks('B')[0] as Cell;
      const dock = marks('D').find(
        (d) => Math.abs(d.c - moor.c) + Math.abs(d.r - moor.r) === 1,
      ) as Cell;
      expect(L.path(g, start, dock)).not.toBeNull();
    });
  it('the island grew east: much more land than before', () => {
    const tpl = data.world.maps.home;
    expect(tpl[0]?.length).toBe(30);
    const g = L.makeGrid(tpl, 0, 0);
    let land = 0;
    for (let r = 0; r < g.h; r++)
      for (let c = 0; c < g.w; c++)
        if (L.groundOf(g, c, r) && L.groundOf(g, c, r) !== 'dock') land++;
    expect(land).toBeGreaterThan(420); // the old island had about 300 land tiles
  });
});
