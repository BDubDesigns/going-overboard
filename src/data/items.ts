import type { GameDataInput } from './schema';
import { tuning as C } from './tuning';

/* Gear: one slot per job. The right one is used by itself: a tree gets your axe, a rock your pickaxe,
   a crab your weapon. No switching. An empty weapon slot means you bonk with your paws. Armor is always
   on (no job to wait for): it takes some of every hit, wears down and needs fixing. */
export const gear: GameDataInput['items']['gear'] = [
  { id: 'axe', name: 'Axe', job: 'Chops trees', on: 'tree', only: 'an axe' },
  { id: 'pick', name: 'Pickaxe', job: 'Mines rocks', on: 'rock', only: 'a pickaxe' },
  { id: 'weapon', name: 'Weapon', job: 'Bonks crabs and Bogdogs', on: 'crab', only: 'a weapon' },
  { id: 'armor', name: 'Armor', job: 'Takes some of each hit', on: null, only: 'armor' },
  { id: 'shovel', name: 'Shovel', job: 'Digs up stumps', on: 'stump', only: 'a shovel' },
];

/* The workbench catalog. Add a row here (and, if you like, a look in the view's LOOKS) and it shows up
   at the workbench; an item with no look of its own gets a plain crate.
   kind: 'tool' goes straight into its gear slot; 'place' goes in your bar to put on the ground ('block' is
   how much of its tile it fills: 1 with a margin, 2 edge to edge); 'wear' your unicorn puts on at once;
   'gift' is made for a castaway and only shows while their quest is open (castaways.ts).
   `fix` is what mends it at the workbench once it's worn down. */
export const catalog: GameDataInput['items']['catalog'] = {
  axe2: {
    name: 'Sturdy axe',
    kind: 'tool',
    cat: 'tools',
    cost: { wood: 6, stone: 4 },
    desc: 'Fells a tree in 4 hits, not 5. Your old axe goes into it',
  },
  gloves: {
    name: 'Claw gloves',
    kind: 'tool',
    cat: 'tools',
    cost: { claw: 2 },
    desc: 'Your first weapon. Beats a crab in 2 bonks, not 3',
  },
  shellArmor: {
    name: 'Crab shell armor',
    kind: 'tool',
    cat: 'tools',
    cost: { shellIntact: 1, shellCracked: 4 },
    fix: { shellCracked: C.SHELL_FIX },
    desc: `Takes half a heart off every hit. Wears down; ${C.SHELL_FIX} cracked shells fix it`,
  },
  fence: {
    name: 'Fence',
    kind: 'place',
    cat: 'outdoor',
    block: 2,
    cost: { wood: 2 },
    desc: 'Joins up with fences beside it',
  },
  lamp: {
    name: 'Crystal lamp',
    kind: 'place',
    cat: 'outdoor',
    block: 1,
    cost: { wood: 2, stone: 2, crystal: 1 },
    desc: 'Glows pink, brightest at night. Crystal is on Pebble Rock',
  },
  campfire: {
    name: 'Campfire',
    kind: 'place',
    cat: 'outdoor',
    block: 1,
    cost: { wood: 3, stone: 5 },
    desc: 'A stone fire ring with logs ready. Light it with 1 flint; 3 logs keep it burning a day',
  },
  chest: {
    name: 'Shell chest',
    kind: 'place',
    cat: 'home',
    block: 1,
    cost: { shellIntact: 1, wood: 4 },
    desc: 'Holds 10 stacks. Made from a whole crab shell',
  },
  bed: {
    name: 'Bed',
    kind: 'place',
    cat: 'home',
    block: 1,
    cost: { wood: 8, shellCracked: 2 },
    desc: 'Sleep through the night. Cracked shells make the headboard',
  },
  // Owliver hands it to you (not on the workbench): put it up and the plaza fills the square round it
  plazaSign: {
    name: 'Plaza sign',
    kind: 'place',
    cat: 'outdoor',
    block: 1,
    cost: {},
    desc: 'Put it up in a clear square and the plaza goes down round it',
  },
  crown: {
    name: 'Flower crown',
    kind: 'wear',
    cat: 'unicorn',
    cost: { starflower: 3 },
    desc: 'For your unicorn. Starflowers grow across the river',
  },
  throne: {
    name: 'Throne',
    kind: 'gift',
    cat: 'home',
    cost: { wood: 6, stone: 3, shellCracked: 2 },
    desc: "For Emperor Payne Gwenn. He won't move in without a proper one",
  },
};

/** The order recipes show at the workbench (gifts aren't here: they show only while asked for). */
export const recipes: GameDataInput['items']['recipes'] = [
  'axe2',
  'gloves',
  'shellArmor',
  'fence',
  'lamp',
  'campfire',
  'chest',
  'bed',
  'crown',
];

/** Workbench tabs. An item shows under the tab its `cat` names (one with no tab: the Home tab). */
export const cats: GameDataInput['items']['cats'] = [
  { id: 'tools', name: 'Tools' },
  { id: 'outdoor', name: 'Outdoor' },
  { id: 'home', name: 'Home' },
  { id: 'unicorn', name: 'Unicorn' },
];

/* Items, stacks and slots. No weight: every item has a stack cap, the most that fit in one slot. Bulk 50
   (wood, stone, sand), rare 20 (crystal), creature drops 10, cooked food 5, tools, gear and intact shells 1.
   `cap` overrides the tier. Tools in your gear slots don't take a bar slot. */
export const tiers: GameDataInput['items']['tiers'] = {
  bulk: 50,
  rare: 20,
  drop: 10,
  food: 5,
  one: 1,
};
/** The stack cap of an item missing from `items` (the code should never need it). */
export const unknownCap: GameDataInput['items']['unknownCap'] = 10;

export const items: GameDataInput['items']['items'] = {
  // the starting tools came off the cruise ship: a fire axe from an emergency case and the bar's ice pick
  axe: {
    name: 'Fire axe',
    tier: 'one',
    gear: 'axe',
    hits: C.HITS,
    about: 'Straight out of the emergency case. Chops trees',
  },
  axe2: { name: 'Sturdy axe', tier: 'one', gear: 'axe', hits: 4 },
  pick: {
    name: 'Ice pick',
    tier: 'one',
    gear: 'pick',
    about: "From the ship's bar. Mines rocks, reluctantly",
  },
  gloves: { name: 'Claw gloves', tier: 'one', gear: 'weapon', dmg: 2 },
  // block: hearts taken off each hit; dur: hits it lasts; fit: which avatar socket gets which piece
  shellArmor: {
    name: 'Crab shell armor',
    tier: 'one',
    gear: 'armor',
    block: C.SHELL_BLOCK,
    dur: C.SHELL_DUR,
    fit: { chest: 'shellPlate', back: 'shellBack', head: 'shellCap' },
  },
  wood: { name: 'Wood', tier: 'bulk' },
  stone: { name: 'Stone', tier: 'bulk' },
  sand: { name: 'Sand', tier: 'bulk' },
  crystal: { name: 'Crystal', tier: 'rare' },
  meat: { name: 'Crab meat', tier: 'drop' },
  claw: { name: 'Crab claw', tier: 'drop' },
  shellCracked: { name: 'Cracked shell', tier: 'drop' },
  shellIntact: { name: 'Intact shell', tier: 'one' },
  fence: { name: 'Fence', cap: 10 },
  lamp: { name: 'Crystal lamp', cap: 5 },
  chest: { name: 'Shell chest', tier: 'one' },
  bed: { name: 'Bed', tier: 'one' },
  starflower: { name: 'Starflower', tier: 'drop' },
  crown: { name: 'Flower crown', tier: 'one' },
  flint: { name: 'Flint', tier: 'rare' },
  campfire: { name: 'Campfire', cap: 5 },
  // food: tap it in your bar to eat or drink it. heal: hearts back. buff: a timed boost (seconds)
  crabCooked: { name: 'Cooked crab', tier: 'food', eat: { heal: C.HEAL_FOOD } },
  tea: { name: 'Starflower tea', tier: 'food', eat: { buff: 'gallop', secs: C.TEA_TIME } },
  // what a Bogdog leaves; leather (dried hide) is ready for bags later
  hide: { name: 'Raw hide', tier: 'drop' },
  bogMeat: { name: 'Bog meat', tier: 'drop' },
  fang: { name: 'Bogdog fang', tier: 'drop' },
  leather: { name: 'Leather', tier: 'drop' },
  bogCooked: { name: 'Bog roast', tier: 'food', eat: { heal: C.HEAL_BOG } },
  throne: { name: 'Throne', tier: 'one' },
  // Dec 21 (Brandon): the first shovel is a shuffleboard cue off the cruise ship's sun deck with a scoop
  // taped to the end. Owliver hands it over with the plaza job; it digs up a stump in DIG_TIME seconds.
  shovel: {
    name: 'Shovelboard',
    tier: 'one',
    gear: 'shovel',
    about: 'A shuffleboard cue from the sun deck, with a scoop taped on. Digs up stumps. Slowly.',
  },
  plazaSign: {
    name: 'Plaza sign',
    tier: 'one',
    about: 'Owliver carved it with his beak. Put it up and the plaza goes down round it.',
  },
};

/* Sockets: named attach points on a body that gear snaps onto (no skeleton: everything is built from
   shapes). An item's `fit` says which piece goes in which socket; the first item wins a socket. */
export const sockets: GameDataInput['items']['sockets'] = {
  player: ['head', 'chest', 'back', 'handR', 'handL'],
  unicorn: ['head', 'back'],
  pet: ['head', 'neck', 'back'],
};

/* What cooks on a campfire: put in `from`, wait `secs`, get one of the row's id. Cooking happens in turn,
   one thing at a time, only while the fire burns. `cooks` is the order on the campfire sheet. */
export const cook: GameDataInput['items']['cook'] = {
  crabCooked: {
    from: { meat: 1 },
    secs: 3,
    desc: `Heals ${C.HEAL_FOOD} hearts. Tap it in your bar to eat`,
  },
  tea: {
    from: { starflower: 2 },
    secs: 4,
    desc: 'Your unicorn gallops faster for a minute. Tap it in your bar',
  },
  bogCooked: {
    from: { bogMeat: 1 },
    secs: 4,
    desc: `Heals ${C.HEAL_BOG} hearts. Bog meat comes from Bogdogs`,
  },
  leather: {
    from: { hide: 1 },
    secs: 8,
    desc: 'Dry a raw hide by the fire. Leather makes bags, soon',
  },
};
export const cooks: GameDataInput['items']['cooks'] = ['crabCooked', 'tea', 'bogCooked', 'leather'];
