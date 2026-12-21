import type { GameDataInput } from './schema';
import { tuning as C } from './tuning';

/* The creature list. Every creature is one entry: its name and bestiary lines, where it lives, how many are
   out by day and by night, when it notices you and gives up, how tough it is, what it takes off you, what it
   drops, what it says, and how it moves (`move`, read by the view). The view has one shared runtime for all
   of them plus a look per `kind` and a `brain` per way of moving. A new creature is one entry here plus its
   look (or borrow one with `model`, and a brain with `brain`).
   Room for what's planned (Notion, Animals & riding): bait, taming, colour variants, a night variant (the
   evil packs) and telegraphed attacks. Nothing reads those yet. */

/** Grumpy things a Bogdog says (Brandon likes reference lines). */
const bogSays = {
  see: ['Hmph!', 'My rock!', "Oh, it's YOU.", 'Grr. Rude.', 'Off my rock!', 'Not today!'],
  pant: ['*huff* *puff*', 'Legs... too short...', 'Give me... a sec...', 'Hold on. Cramp.'],
  lose: ['...and STAY gone!', 'Ugh. Fine.', "I wasn't even trying.", 'Hmph. Fast horse.'],
  ride: ['Too high! No fair!', 'Get DOWN here!', 'Come back here!'],
  down: ["I've made a huge mistake.", 'Worth it.', 'Tell my mom...', 'Rude!'],
  bite: ['CHOMP!', 'Nom.', 'Gotcha!'],
};

export const creatures: GameDataInput['creatures']['creatures'] = {
  crab: {
    kind: 'crab',
    name: 'Clacker',
    what: 'Beach crab',
    ev: 'crab',
    brain: 'scuttle',
    desc: 'Walks sideways, thinks sideways, pinches straight ahead.',
    where: 'The beach on your home island, never near the dock',
    island: 0,
    zone: { rule: 'beach', near: C.CRAB_NEAR, calm: C.CRAB_CALM, onFoot: true },
    count: { day: C.CRABS, night: C.CRABS },
    mood: { type: 'warn', warn: C.CRAB_WARN, angry: C.CRAB_ANGRY },
    hp: C.CRAB_HP,
    back: C.CRAB_BACK,
    // hearts it takes naked (armor takes some off); big: now and then a harder one
    hurts: {
      hearts: C.PINCH,
      big: { hearts: C.PINCH_BIG, chance: C.PINCH_BIG_CHANCE, pop: 'Big pinch!' },
      kb: 7,
      sfx: ['pinch', 'ouch'],
      buzz: [30, 30, 40],
      shake: 0.45,
      ouch: true,
    },
    bonk: { stun: 0.6, cool: 0.8, kb: 5, puffs: 8, spread: 1.1 },
    move: { WALK: 1.3, CHASE: 3, CLOSE: 1.15, PINCH: 1.7, WIND: 0.45, COOL: 1.4, R: 0.35 },
    spawn: {
      spread: true,
      away: 5,
      apart: 3,
      awayAlways: true,
      jitter: 0,
      pop: 'grow',
      afterIntro: 'surf', // none until you've got the axe on and the first tree down (Brandon, Dec 21)
    },
    drops: [
      { id: 'meat' },
      { id: 'shellIntact', chance: C.SHELL_INTACT, or: 'shellCracked' },
      { id: 'claw', chance: C.CLAW_CHANCE },
    ],
    downTip: {
      id: 'crabDown',
      text: 'Crab meat and a shell! A whole shell makes a chest',
      secs: 4,
    },
    says: null,
    // where bonk stars come from, pips and fade height, its blob shadow
    look: { aim: [0.3, 0.4], pips: 1.3, fade: [0.3, 0.4], shadow: [0.42, 0.4] },
    // the bestiary camera: how close to look, and how high its middle sits
    view: { dist: 2.6, y: 0.32, size: 1 },
    tame: false,
    bait: [],
    variants: [],
    night: null,
    attacks: [],
  },
  bog: {
    kind: 'bog',
    name: 'Bogdog',
    what: 'Grumpy swamp wolf',
    ev: 'bog',
    brain: 'charger',
    desc: 'Short legs, short temper, one very proud fang.',
    where: 'Pebble Rock, never near the dock',
    island: 1,
    zone: { rule: 'land', calm: C.BOG_CALM },
    // day: [lo, hi] picked by the game day (seed and salt hash the day)
    count: { day: [1, C.BOG_DAY], night: C.BOG_NIGHT, seed: 4111, salt: 7 },
    mood: { type: 'charge', see: C.BOG_SEE, lose: C.BOG_LOSE },
    hp: C.BOG_HP,
    back: C.BOG_BACK,
    hurts: {
      hearts: C.BITE,
      kb: 8,
      sfx: ['ouch'],
      buzz: [30, 30, 50],
      shake: 0.5,
      always: 'chomp',
      line: 'bite',
    },
    bonk: { stun: 0.55, cool: 0.7, kb: 5.5, puffs: 9, spread: 1.2, sfx: 'yelp' },
    move: {
      WALK: 1.1,
      CHASE: 5.8,
      DASH: 3,
      PANT: 1.7,
      REV: 0.55,
      CLOSE: 1.05,
      BITE: 1.55,
      WIND: 0.38,
      COOL: 1.1,
      R: 0.42,
    },
    spawn: { spread: false, away: 6, apart: 3, awayAlways: false, jitter: 0.6, pop: 'puff' },
    drops: [{ id: 'hide' }, { id: 'bogMeat' }, { id: 'fang', chance: C.FANG_CHANCE }],
    downTip: {
      id: 'bogDown',
      text: 'Raw hide and bog meat! Dry the hide by your campfire to make leather. Cook the meat to heal',
      secs: 5.5,
    },
    says: bogSays,
    look: { aim: [0.45, 0.55], pips: 1.35, fade: [0.5, 0.5], shadow: [0.55, 0.6] },
    view: { dist: 3.1, y: 0.5, size: 1 },
    // later (Dec 19 plans): traps and bait, taming one as a pet, colour combos, the red-eyed night packs
    tame: false,
    bait: [],
    variants: [],
    night: null,
    // three telegraphed attacks picked by distance, with these hearts naked (Brandon's numbers). Nothing
    // reads them yet; until then a Bogdog's charge bite takes `hurts.hearts`.
    attacks: [
      { id: 'bite', range: 'close', hearts: 3, tell: 'butt wiggle, red circle' },
      { id: 'spin', range: 'middle', hearts: 2, tell: 'growing red ring' },
      { id: 'lunge', range: 'far', hearts: 3, tell: 'turns, red line' },
    ],
  },
};

/** Bestiary order. */
export const creatureIds: GameDataInput['creatures']['creatureIds'] = ['crab', 'bog'];

/** The bestiary's words for drop odds and for a creature you haven't met. */
export const bestiary: GameDataInput['creatures']['bestiary'] = {
  odds: { always: 0.99, often: 0.45 },
  unknown: {
    name: '???',
    what: 'Not met yet',
    desc: 'Keep exploring. Something lives out there.',
  },
  /** What a creature with no lines of that kind says. */
  fallbackLine: 'Hmph.',
};
