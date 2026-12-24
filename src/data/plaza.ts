import type { GameDataInput } from './schema';

/* The plaza (Brandon, Dec 19-20): a clear square on your home island where everyone gathers. Nobody builds on
   it and nothing grows on it. Owliver's first job after the opening: he hands you the plaza sign; in build
   mode it shows the plaza's whole square as an outline on the grid, each tile green when it's clear and red
   when something's in the way (a tree, a rock, something you built, water). Clear the red tiles, then put the
   sign up: the ground turns to paving with the sign in the middle. Pick the sign up again to move it. */
export const plaza: GameDataInput['plaza'] = {
  size: 5, // the square, in tiles (odd, so the sign has a middle tile)
  sign: 'plazaSign',
  wait: 12, // seconds of calm after the opening before Owliver comes to you with the job
  /** Your unicorn only comes to say hi once the plaza is up (Brandon, Dec 21: it came too early). New
   *  castaways wait for it too: their gate says `plaza`. */
  unicornAfter: true,
  ask: [
    'Before anyone else washes up, this island needs a plaza. A town square. Somewhere to stand around and complain together.',
    "Here's the sign. I carved it myself. With my beak. Do not ask how long that took.",
    'A plaza needs clear ground. Chop the trees, mine the rocks right out, and dig up every stump.',
    'Dig with what? With this. A shuffleboard cue from the sun deck. I taped a scoop on it. I call it the Shovelboard.',
    'Pick a spot, clear it, then put the sign up. {build} And nothing grows back overnight here, so choose wisely.',
  ],
  /** The lines of `ask` that hand you the sign, then the Shovelboard. */
  give: 1,
  shovel: 3,
  /** He says this if you lost the sign before putting it up, and hands you another. */
  again: [
    "Lost the sign? I carved a spare. Out of the original's cousin. Try not to throw this one in the sea.",
  ],
  /** ...and this if the Shovelboard went missing. */
  againShovel: ['You lost the Shovelboard? The sun deck had six. I have five left. Here.'],
  built: [
    'A plaza! Look at it. It is square. It is open. It is, if I may, civic.',
    'From now on, nothing grows here and nobody builds here. Castaways will gather here. Probably to complain about the buffet.',
  ],
  pill: 'Put up the plaza sign',
  /** `{build}` in a line: how to start placing it on this device. */
  build: { touch: 'Tap Build, then the sign in your bar.', keys: 'Press B, then pick the sign.' },
  /** Build mode hints while you aim the plaza. */
  hint: {
    clear: 'Clear the red tiles first: {what}',
    water: 'The plaza has to fit on land you can walk to. Try somewhere else',
    move: 'Tap a tile or drag the sign to move the plaza. Red tiles have something in the way',
    keep: 'Keep the plaza clear',
  },
};
