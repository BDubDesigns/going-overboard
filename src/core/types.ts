// The shapes the rules work on. Plain data, no rendering: the view keeps these and draws them.

export type Ground = 'sand' | 'grass' | 'stone' | 'dock';

export interface Cell {
  c: number;
  r: number;
}

/** An island's tile grid, centred on (cx, cz). Tile (c, r) is ground[r * w + c]. */
export interface Grid {
  w: number;
  h: number;
  cx: number;
  cz: number;
  ground: (Ground | null)[];
  /** 0 open; 1 a blocker with a margin round it (tree, rock, lamp); 2 fills the tile edge to edge (fence). */
  solid: number[];
  /** Every tile of each map character, e.g. marks['@'] is the start tile. */
  marks: Partial<Record<string, Cell[]>>;
}

export interface Stack {
  id: string;
  n: number;
}
export type Slot = Stack | null;
export type Slots = Slot[];

/** Your gear (one slot per job), what your unicorn wears, and hits left on each piece of armor. */
export interface Kit {
  gear: Slots;
  wear: string[];
  dur: Record<string, number>;
}

export interface Swing {
  on: boolean;
  t: number;
  hit: boolean;
  queued: boolean;
}
export type SwingEvent = 'impact' | 'end' | 'restart';

export interface Tree {
  state: 'up' | 'falling' | 'down';
  hits: number;
  timer: number;
}

export interface Rock {
  kind: 'stone' | 'crystal';
  max: number;
  left: number;
}

export interface Clock {
  day: number;
  t: number;
}

export interface Sky {
  night: boolean;
  u: number;
  up: number;
  day: number;
  sun: number;
  moon: number;
  warm: number;
}

export interface Health {
  hp: number;
  max: number;
  safe: number;
  calm: number;
  heal: number;
}

export interface Fire {
  list: string[];
  t: number;
  fuel: number;
  lit: boolean;
}

export interface Mob {
  hp: number;
  back: number;
}

export interface DexEntry {
  met: number;
  bonked: number;
  seen: boolean;
}
export type Dex = Record<string, DexEntry>;

export interface Task {
  k: string;
  need: number;
  have: number;
  pay: number;
  done: boolean;
  x2: boolean;
}

export interface Quests {
  hs: number;
  day: number;
  dayDone: number;
  tasks: Task[];
  counts: Record<string, number>;
  stamps: Record<string, number>;
}

export interface Intro {
  step: 'wake' | 'gear' | 'job' | 'reward' | 'done';
  guide: string;
  phone: boolean;
}

export interface CastState {
  at: 'beach' | 'quest' | 'home';
  fs: number;
  spot?: Cell;
  hut?: Cell;
}
export type Cast = Record<string, CastState>;

/** A function giving a number in [0, 1). */
export type Rand = () => number;
