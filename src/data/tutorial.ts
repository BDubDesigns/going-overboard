import type { GameDataInput } from './schema';

/* The tutorial pointer and the "New item!" card. The pointer is one reusable piece (the view's coach): a
   green ring pulsing round one thing on screen, a tip box saying what to do, and an arrow from the tip to the
   ring. The ring always takes the shape of what it points at (round for a round button), read from the
   element itself. Each step names its target by a key the view knows how to find:
     quickBar           the whole quick bar along the bottom
     gearButton         the Gear button, top right
     gearSlot:<slot>    a slot on the Gear page (axe, pick, weapon, armor)
     gearBar:<item>     the slot in the Gear page's "Your bar" holding that item
     barItem:<item>     the slot in your quick bar holding that item
   `from` puts the tip off to one side, so the arrow comes in at a slant and misses a label above the target.
   Show a step from the view with coachShow('<step id>'), or while a castaway's line is up with their
   `points` (src/data/castaways.ts). */
export const tutorial: GameDataInput['tutorial'] = {
  card: { title: 'New item!', ok: 'Nice!' },
  phone: {
    name: 'Phone',
    about: 'Washed up with the deck chairs. Tasks, Goals and Horseshoes live in here',
  },
  steps: {
    quickBar: {
      target: 'quickBar',
      text: 'Your quick bar. Everything you carry goes here',
      from: 'left',
    },
    gearButton: { target: 'gearButton', text: 'Tap Gear to put your tools on' },
    // on the Gear page: first the axe in your bar, then (once you lift it) the slot it goes in
    pickAxe: {
      target: 'gearBar:axe',
      text: 'Tap your fire axe to put it on, or hold it and drag it up',
      from: 'right',
    },
    dropAxe: { target: 'gearSlot:axe', text: 'Drop it in the Axe slot', from: 'right' },
    // a hand-over that won't fit: the castaway waits, and this shows you how to make room
    makeRoom: {
      target: 'quickBar',
      text: 'Hold something in your bar and drag it onto the sand to drop it',
      from: 'left',
    },
  },
};
