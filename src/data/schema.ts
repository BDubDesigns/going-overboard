import { z } from 'zod';
import { logsSchema } from './logs';
import { tuning } from './tuning';

const positive = z.number().positive();
const nonNeg = z.number().min(0);
const count = z.number().int().min(0);
const chance = z.number().min(0).max(1);
/** A colour as a 0xRRGGBB number. */
const colour = z.number().int().min(0).max(0xffffff);
const id = z.string().min(1);
/** item id -> how many */
const costs = z.record(id, z.number().int().positive());
const lines = z.array(z.string().min(1));
const pair = z.tuple([z.number(), z.number()]);

/** Every rules number (src/data/tuning.ts). Most are plain non-negative numbers; a few are checked closer.
 * The keys come from tuning.ts itself, so each constant keeps its own name and type; strict() still
 * rejects a key that's misspelled where it's overridden here. */
type TuningKey = Exclude<keyof typeof tuning, 'ROCK_SEED' | 'MORNING_SEED'>;
const tuningNumbers = Object.fromEntries(Object.keys(tuning).map((key) => [key, nonNeg])) as Record<
  TuningKey,
  typeof nonNeg
>;
export const tuningSchema = z
  .object({
    ...tuningNumbers,
    TILE: positive,
    DAY: positive,
    SUN: positive,
    FADE: positive,
    BAR: z.number().int().positive(),
    CHEST_SLOTS: z.number().int().positive(),
    HEARTS: z.number().int().positive(),
    NAME_MAX: z.number().int().positive(),
    SHELL_INTACT: chance,
    CLAW_CHANCE: chance,
    FIND_INTACT: chance,
    SAPLING_CHANCE: chance,
    RARE_CHANCE: chance,
    FLINT_CHANCE: chance,
    FANG_CHANCE: chance,
    PINCH_BIG_CHANCE: chance,
    KO_SHARE: chance,
    DEAD: z.number().min(0).lt(1),
    ROCK_SEED: pair,
    MORNING_SEED: pair,
  })
  .strict();

const ground = z.enum(['sand', 'grass', 'stone', 'dock']);
/** A [least, most] count, both included. */
const fromTo = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
export const worldSchema = z.object({
  maps: z.object({
    home: z.array(z.string().min(1)).min(1),
    pebble: z.array(z.string().min(1)).min(1),
  }),
  ground: z.record(z.string().length(1), ground),
  heights: z.record(ground, positive),
  unicornNames: z.array(z.string().min(1)).min(1),
  wild: z.object({
    groves: fromTo,
    groveTrees: fromTo,
    groveSpread: positive,
    pinkGrove: z.number().min(0).max(1),
    loneTrees: fromTo,
    rockPiles: fromTo,
    pileRocks: fromTo,
    flowers: fromTo,
    apart: positive,
    clear: z.number().int().min(0),
    wake: z.object({ side: count, behind: count, toCamera: count }),
    front: z.object({
      rows: count,
      fill: fromTo,
      stump: z.number().min(0).max(1),
      sapling: z.number().min(0).max(1),
    }),
    nearStart: fromTo,
  }),
});

const gearSlot = z.enum(['axe', 'pick', 'weapon', 'armor', 'shovel']);
export const itemsSchema = z.object({
  gear: z.array(
    z.object({
      id: gearSlot,
      name: id,
      job: id,
      on: z.enum(['tree', 'rock', 'crab', 'stump']).nullable(),
      only: id,
    }),
  ),
  catalog: z.record(
    id,
    z.object({
      name: id,
      kind: z.enum(['tool', 'place', 'wear', 'gift']),
      cat: id,
      cost: costs,
      fix: costs.optional(),
      block: z.union([z.literal(1), z.literal(2)]).optional(),
      desc: z.string(),
    }),
  ),
  recipes: z.array(id),
  cats: z.array(z.object({ id, name: id })).min(1),
  tiers: z.record(z.enum(['bulk', 'rare', 'drop', 'food', 'one']), z.number().int().positive()),
  unknownCap: z.number().int().positive(),
  items: z.record(
    id,
    z.object({
      name: id,
      tier: z.enum(['bulk', 'rare', 'drop', 'food', 'one']).optional(),
      cap: z.number().int().positive().optional(),
      gear: gearSlot.optional(),
      hits: z.number().int().positive().optional(),
      dmg: positive.optional(),
      block: positive.optional(),
      dur: z.number().int().positive().optional(),
      /** One line for the "New item!" card the first time someone hands it to you. */
      about: z.string().optional(),
      fit: z.record(id, id).optional(),
      eat: z
        .object({ heal: positive.optional(), buff: id.optional(), secs: positive.optional() })
        .optional(),
    }),
  ),
  sockets: z.record(id, z.array(id)),
  cook: z.record(id, z.object({ from: costs, secs: positive, desc: z.string() })),
  cooks: z.array(id),
});

const creatureSchema = z.object({
  kind: id,
  /** Borrow another kind's look (`model`) or brain. */
  model: id.optional(),
  name: id,
  what: id,
  ev: id,
  brain: z.enum(['scuttle', 'charger']),
  desc: z.string(),
  where: z.string(),
  island: count,
  zone: z.object({
    rule: z.enum(['beach', 'land']),
    near: count.optional(),
    calm: count,
    onFoot: z.boolean().optional(),
  }),
  count: z.object({
    day: z.union([count, z.tuple([count, count])]),
    night: count,
    seed: count.optional(),
    salt: count.optional(),
  }),
  mood: z.discriminatedUnion('type', [
    z.object({ type: z.literal('warn'), warn: count, angry: count }),
    z.object({ type: z.literal('charge'), see: count, lose: count }),
  ]),
  hp: z.number().int().positive(),
  back: positive,
  hurts: z.object({
    hearts: positive,
    big: z.object({ hearts: positive, chance, pop: z.string() }).optional(),
    kb: nonNeg,
    sfx: z.array(id),
    buzz: z.array(count),
    shake: nonNeg,
    ouch: z.boolean().optional(),
    always: id.optional(),
    line: id.optional(),
  }),
  bonk: z.object({
    stun: nonNeg,
    cool: nonNeg,
    kb: nonNeg,
    puffs: count,
    spread: nonNeg,
    sfx: id.optional(),
  }),
  move: z.record(z.string(), nonNeg),
  spawn: z.object({
    spread: z.boolean(),
    away: nonNeg,
    apart: nonNeg,
    awayAlways: z.boolean(),
    jitter: nonNeg,
    pop: z.enum(['grow', 'puff']),
    /** 'surf': none come out until the opening is done (axe on, first tree down, phone in hand); then the
     * first few scuttle up out of the sea near you and the guide says his `crabs` lines (Brandon, Dec 21). */
    afterIntro: z.enum(['surf']).optional(),
  }),
  drops: z.array(
    z.object({
      id,
      chance: chance.optional(),
      or: id.optional(),
      n: z.number().int().positive().optional(),
    }),
  ),
  downTip: z.object({ id, text: z.string().min(1), secs: positive }),
  says: z.record(id, lines).nullable(),
  look: z.object({ aim: pair, pips: nonNeg, fade: pair, shadow: pair }),
  view: z.object({ dist: positive, y: z.number(), size: positive }),
  tame: z.boolean(),
  bait: z.array(id),
  variants: z.array(z.unknown()),
  night: z.unknown().nullable(),
  attacks: z.array(z.object({ id, range: id, hearts: positive, tell: z.string() })),
});
export type Creature = z.output<typeof creatureSchema>;

export const creaturesSchema = z.object({
  creatures: z.record(id, creatureSchema),
  creatureIds: z.array(id),
  bestiary: z.object({
    odds: z.object({ always: chance, often: chance }),
    unknown: z.object({ name: z.string(), what: z.string(), desc: z.string() }),
    fallbackLine: z.string().min(1),
  }),
});

const castawaySchema = z.object({
  name: id,
  short: id.optional(),
  look: id,
  first: z.boolean().optional(),
  body: z.object({
    kind: id,
    r: positive,
    walk: id,
    speed: positive,
    fly: z.boolean(),
    flyAt: positive.optional(),
    talkY: positive,
    voice: id,
  }),
  gate: z
    .object({
      phone: z.boolean().optional(),
      /** only once the plaza is up (Brandon, Dec 21) */
      plaza: z.boolean().optional(),
      counts: z.record(id, count).optional(),
      after: z.array(id).optional(),
    })
    .optional(),
  hello: lines,
  ask: lines.optional(),
  nudge: lines,
  thanks: lines.optional(),
  movedIn: lines.optional(),
  reward: lines.optional(),
  gift: count.optional(),
  /** Tools the guide hands you: `line` is the line of `hello` (or `reward`) that hands `item` over,
   *  into your quick bar (`to: 'bar'`, you put it on yourself) or straight into its gear slot. */
  gives: z
    .object({
      hello: z.object({ line: count, item: id, to: z.enum(['bar', 'gear']) }).optional(),
      reward: z.object({ line: count, item: id, to: z.enum(['bar', 'gear']) }).optional(),
    })
    .optional(),
  /** The tutorial pointer while a line is up: on line `line` of `hello` or `reward`, show tutorial step
   * `step` (src/data/tutorial.ts), so the pointer lands on the thing the line is talking about. */
  points: z
    .object({
      hello: z.array(z.object({ line: count, step: id })).optional(),
      reward: z.array(z.object({ line: count, step: id })).optional(),
    })
    .optional(),
  /** What they say when a hand-over won't fit in your bar: the hand-over waits until you make room. */
  full: lines.optional(),
  /** The guide's lines when the crabs first come out of the surf, at the end of the opening. */
  crabs: lines.optional(),
  /** The guide's lines once you've put on the tool he gave you to your bar (the opening's gear step). */
  geared: lines.optional(),
  idle: lines,
  cross: z.record(id, z.record(id, lines)).optional(),
  quests: z
    .record(
      id,
      z.object({
        give: id,
        recipe: id.optional(),
        then: z.literal('hut'),
        pill: z.string(),
        icon: id,
      }),
    )
    .optional(),
  friend: z
    .object({
      tiers: z
        .array(z.object({ id, quest: id.nullable().optional(), treat: id.nullable().optional() }))
        .min(1),
    })
    .optional(),
});
export type Castaway = z.output<typeof castawaySchema>;

export const castawaysSchema = z.object({
  gaits: z.record(id, z.object({ bob: nonNeg, rate: nonNeg, tilt: nonNeg })),
  castaways: z.record(id, castawaySchema),
  speech: z.object({ actTouch: z.string(), actKeys: z.string(), dirDefault: z.string() }),
});

export const questsSchema = z.object({
  phone: z.object({ tasks: z.number().int().positive(), double: count }),
  tasks: z.array(
    z.object({
      k: id,
      lo: positive,
      hi: positive,
      step: positive.optional(),
      per: positive,
      uni: z.boolean().optional(),
      say: z.object({ one: z.string().min(1), many: z.string().min(1) }),
    }),
  ),
  unicornDefault: z.string().min(1),
  goals: z.array(
    z.object({ id, name: id, ev: id, at: z.array(z.number().int().positive()).min(1), unit: id }),
  ),
  goalPay: z.array(z.number().int().positive()),
  events: z.array(id),
});

export const lookSchema = z.object({
  palette: z.record(id, colour),
  rainbow: z.array(colour).min(1),
});

export const savesSchema = z.object({ key: id, everyS: positive });

/** Getting up off the beach after the waking tap: poses on a timeline (src/data/wake.ts). */
const wakePose = z.object({
  t: nonNeg,
  lean: z.number(),
  y: nonNeg,
  arms: z.number(),
  legs: z.number(),
  /** the shins fold back at the knee (0 straight; about 1.5 kneeling, shins flat on the sand) */
  knees: z.number(),
  /** the arms swing out sideways (lying there, so a hand isn't in front of your face) */
  spread: z.number(),
  turn: z.number(),
});
export const wakeSchema = z.object({
  keys: z.array(wakePose).min(2),
  /** Lying there with your head turned: a shake of the head, side to side (radians either way). */
  headShake: z.object({ at: nonNeg, secs: positive, amp: nonNeg, times: count }),
  birdsAt: nonNeg,
  camOutAt: nonNeg,
  coughs: z.array(nonNeg),
  cough: z.object({ secs: positive, lean: z.number(), head: z.number(), sand: count }),
  shake: z.object({ at: nonNeg, secs: positive, tilt: nonNeg, times: count }),
  /** On a brand new island the get-up pauses at `at` (on hands and knees) for you to pick your look: you lift
   *  your face (`lift`, radians) over `secs`, and lower it again when you're done. */
  edit: z.object({ at: nonNeg, lift: nonNeg, secs: positive }),
  sayAt: nonNeg,
  doneAt: positive,
});

/** Your look (src/data/avatar.ts): skin, hair, and face parts drawn as flat stickers from filled shapes. */
const facePart = z.object({
  id,
  name: id,
  /** Filled shapes on the part's own grid (SVG path: M, L, H, V, C, Z only); colour is a palette name or
   *  `skinShade`. */
  shapes: z.array(z.object({ d: z.string().regex(/^[MLHVCZ\d\s.-]+$/), color: id })),
});
const swatch = z.object({ id, name: id, color: z.number().int().min(0) });
const lookPick = z.object({ skin: id, hair: id, hairColor: id, eyes: id, nose: id, mouth: id });
const lookPart = z.enum(['skin', 'hair', 'hairColor', 'eyes', 'nose', 'mouth']);
export const avatarSchema = z.object({
  unit: positive,
  at: z.object({
    eyes: z.object({ x: z.number(), y: z.number() }),
    nose: z.object({ x: z.number(), y: z.number() }),
    mouth: z.object({ x: z.number(), y: z.number() }),
  }),
  skins: z.array(swatch).min(1),
  hairColors: z.array(swatch).min(1),
  hairs: z.array(z.object({ id, name: id })).min(1),
  eyes: z.array(facePart).min(1),
  noses: z.array(facePart).min(1),
  mouths: z.array(facePart).min(1),
  start: lookPick,
  /** The picker's tabs, left to right; each shows one row of choices per part (every part on exactly one tab). */
  tabs: z
    .array(z.object({ label: id, parts: z.array(z.object({ part: lookPart, label: id })).min(1) }))
    .min(1),
});

export const plazaSchema = z.object({
  size: z.number().int().min(3),
  sign: id,
  wait: nonNeg,
  unicornAfter: z.boolean(),
  ask: lines,
  give: count,
  shovel: count,
  again: lines,
  againShovel: lines,
  built: lines,
  pill: id,
  build: z.object({ touch: id, keys: id }),
  hint: z.object({ clear: id, water: id, move: id, keep: id }),
});

/** The tutorial pointer (a pulsing ring on something, a tip box and an arrow to it) and the "New item!"
 *  card. A step names its target by a key the view knows (`gearButton`, `gearSlot:axe`, ...). */
export const tutorialSchema = z.object({
  card: z.object({ title: id, ok: id }),
  phone: z.object({ name: id, about: z.string() }),
  steps: z.record(
    id,
    z.object({
      target: id,
      text: z.string(),
      /** Where the tip sits: straight above or below the target (default), or off to one side so the arrow
       * comes in at a slant and misses a label right above the target. */
      from: z.enum(['straight', 'right', 'left']).optional(),
    }),
  ),
});

export const viewSchema = z.object({
  /** Cap on devicePixelRatio: cheap phones with 3x screens can't fill every pixel. */
  maxPixelRatio: z.number().min(1).max(4),
});

export const timingSchema = z.object({
  /** Longest frame step the rules accept (s): a hitch or a backgrounded tab can't jump the game. */
  maxStepS: positive,
});

export const gameDataShape = z.object({
  tuning: tuningSchema,
  world: worldSchema,
  items: itemsSchema,
  creatures: creaturesSchema,
  castaways: castawaysSchema,
  quests: questsSchema,
  look: lookSchema,
  saves: savesSchema,
  view: viewSchema,
  timing: timingSchema,
  tutorial: tutorialSchema,
  wake: wakeSchema,
  avatar: avatarSchema,
  /** The playtest log and the grown-ups' menu (src/data/logs.ts). */
  logs: logsSchema,
  /** The plaza and its sign (src/data/plaza.ts). */
  plaza: plazaSchema,
});

/** The data as written in src/data (before validation). */
export type GameDataInput = z.input<typeof gameDataShape>;
/** The validated data the game reads. */
export type GameData = z.output<typeof gameDataShape>;
export type Tuning = GameData['tuning'];
export type ItemDef = GameData['items']['items'][string];
export type CatalogEntry = GameData['items']['catalog'][string];
