import type { GameDataInput } from './schema';
/* The phone: daily tasks and long goals, both paying Horseshoes.
   Always `tasks` tasks. Finish one, tap it on the phone to collect, and a new one takes its place (endless).
   The first `double` tasks finished each game day pay double (the game's own day, never the real one).
   Goals: long counts with 4 tiers each; every tier pays Horseshoes and adds a stamp. */

export const phone: GameDataInput['quests']['phone'] = { tasks: 5, double: 5 };

/* One kind of task each. lo..hi is how many it asks for (in steps of `step`); pay is `per` each, rounded to
   5 (at least 5). `uni`: needs your unicorn. `say`: its text, `one` for a need of 1, `many` otherwise;
   {n} is the number and {u} your unicorn's name (or `unicornDefault`). */
export const tasks: GameDataInput['quests']['tasks'] = [
  {
    k: 'tree',
    lo: 2,
    hi: 4,
    per: 10,
    say: { one: 'Chop down a tree', many: 'Chop down {n} trees' },
  },
  {
    k: 'rock',
    lo: 1,
    hi: 3,
    per: 15,
    say: { one: 'Mine a rock till it crumbles', many: 'Mine {n} rocks till they crumble' },
  },
  { k: 'crab', lo: 1, hi: 2, per: 20, say: { one: 'Bonk a crab', many: 'Bonk {n} crabs' } },
  {
    k: 'craft',
    lo: 1,
    hi: 2,
    per: 20,
    say: {
      one: 'Craft something at the workbench',
      many: 'Craft {n} things at the workbench',
    },
  },
  {
    k: 'bloom',
    lo: 2,
    hi: 3,
    per: 10,
    uni: true,
    say: { one: 'Pick a starflower', many: 'Pick {n} starflowers' },
  },
  {
    k: 'jump',
    lo: 1,
    hi: 3,
    per: 15,
    uni: true,
    say: { one: 'Leap the river on {u}', many: 'Leap the river on {u} {n} times' },
  },
  {
    k: 'ride',
    lo: 200,
    hi: 400,
    step: 50,
    per: 0.1,
    uni: true,
    say: { one: 'Ride {n} m on {u}', many: 'Ride {n} m on {u}' },
  },
  {
    k: 'cook',
    lo: 1,
    hi: 3,
    per: 15,
    say: {
      one: 'Cook something on your campfire',
      many: 'Cook {n} things on your campfire',
    },
  },
];
export const unicornDefault: GameDataInput['quests']['unicornDefault'] = 'your unicorn';

export const goals: GameDataInput['quests']['goals'] = [
  { id: 'lumber', name: 'Lumberjack', ev: 'tree', at: [5, 25, 100, 500], unit: 'trees' },
  { id: 'rocks', name: 'Rock Hound', ev: 'rock', at: [5, 25, 100, 500], unit: 'rocks' },
  { id: 'crabs', name: 'Crab Wrangler', ev: 'crab', at: [3, 10, 50, 200], unit: 'crabs' },
  { id: 'maker', name: 'Maker', ev: 'craft', at: [1, 5, 25, 100], unit: 'crafts' },
  { id: 'leaper', name: 'Rainbow Leaper', ev: 'jump', at: [1, 10, 50, 200], unit: 'river leaps' },
  {
    id: 'picker',
    name: 'Starflower Picker',
    ev: 'bloom',
    at: [5, 20, 100, 300],
    unit: 'starflowers',
  },
  { id: 'cook', name: 'Camp Cook', ev: 'cook', at: [1, 10, 50, 200], unit: 'things cooked' },
];
/** What each goal tier pays (the top tier pays extra for now). */
export const goalPay: GameDataInput['quests']['goalPay'] = [30, 100, 300, 1000];
/** Everything the phone counts. 'bog' is counted, with no task or goal yet. */
export const events: GameDataInput['quests']['events'] = [
  'tree',
  'rock',
  'crab',
  'craft',
  'bloom',
  'jump',
  'ride',
  'cook',
  'bog',
];
