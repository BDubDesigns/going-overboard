import type { GameDataInput } from './schema';

/* The tutorial pointer and the "New item!" card. The pointer is one reusable piece (the view's coach): a
   green ring pulsing round one thing on screen, a tip box saying what to do, and an arrow from the tip to the
   ring. Each step names its target by a key the view knows how to find:
     gearButton         the Gear button, top left
     gearSlot:<slot>    a slot on the Gear page (axe, pick, weapon, armor)
     barItem:<item>     the slot in your quick bar holding that item
   Add a step here and show it from the view with coachShow('<step id>'). */
export const tutorial: GameDataInput['tutorial'] = {
  card: { title: 'New item!', ok: 'Nice!' },
  phone: {
    name: 'Phone',
    about: 'Washed up with the deck chairs. Tasks, Goals and Horseshoes live in here',
  },
  steps: {
    gearButton: { target: 'gearButton', text: 'Tap Gear to put your tools on' },
    equipAxe: {
      target: 'gearSlot:axe',
      text: 'Press and hold your fire axe, then drag it up into the Axe slot',
    },
  },
};
