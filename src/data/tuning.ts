// Every rules number in the game: timings, distances, caps, odds and counts. The names are the toy's
// (`C.SWING` and so on) so the code that reads them reads the same thing it always did.
// Ported from Unicorn Island toy 16 (the `C` block of its rules script), values unchanged.

const DAY = 900; // one game day in seconds: 10 minutes of sun, then 5 of night. A day starts at sunrise

export const tuning = {
  SWING: 0.42, // one swing, seconds
  WIND: 0.17, // arm up
  IMPACT: 0.26, // tool meets wood or stone
  HITS: 5, // hits to fell a tree with the starting axe (the sturdy axe takes fewer, see items)
  LOGS: 3, // logs from a tree
  REGROW: DAY, // a stump grows back after a whole game day (Brandon, Dec 21: not instantly); dig it up and it's gone
  DIG_TIME: 4.5, // seconds to dig up a stump with the Shovelboard (walk away to stop; nothing lost)
  JOY_R: 56, // joystick throw in px
  DEAD: 0.12, // joystick dead zone (fraction)
  SPEED: 5.2, // walk speed, units per second
  REACH: 2.1, // how close a tree or rock must be to hit it
  CLOSE: 1.1, // you step in to this distance as you swing
  TILE: 2, // one grid tile, in world units (a unicorn fits through a one-tile gap)
  INSET: 0.32, // a tree or rock blocks its tile minus this margin on each side
  BODY: 0.32, // the walker's half-width (a mount can be wider later)
  DAY,
  SUN: 600, // ...seconds of sunlight (the rest is night)
  FADE: 45, // seconds the light takes to come up at dawn and go down at dusk
  START_T: 75, // a brand new game starts a little after sunrise, in full light
  ROCK_HITS: 4, // stone from a rock each day
  CRYSTAL_HITS: 3, // crystal from a pink rock each day
  PEBBLE_ROCKS: 9, // rocks on Pebble Rock each day
  PEBBLE_PINK: 2, // ...of which hold crystal
  BENCH_REACH: 1.9, // how close you stand to use the workbench (or a chest)
  BAR: 5, // slots in your quick bar (a leather backpack adds 5 later)
  CHEST_SLOTS: 10, // slots in a shell chest
  CRABS: 3, // beach crabs on the home island
  CRAB_NEAR: 3, // crabs stay within this many tiles of the sea
  CRAB_CALM: 4, // ...and this many tiles away from the dock, so the walk to the boat stays peaceful
  CRAB_WARN: 3, // a crab clacks a warning when you're this many tiles away or closer
  CRAB_ANGRY: 2, // ...and comes at you within this many tiles
  CRAB_HP: 3, // bonks to beat a crab with your paws (claw gloves bonk for 2)
  CRAB_BACK: 45, // seconds until a beaten crab is replaced by a new one
  SHELL_INTACT: 0.25, // chance the shell comes off whole (else cracked)
  CLAW_CHANCE: 0.35, // chance of a claw too
  FINDS_MAX: 6, // most beach finds lying about at once (they wait for you; this stops a pile-up)
  FIND_INTACT: 0.18, // chance a shell washed up at sunrise is whole
  FINDS_MIN: 2, // shells washed up each sunrise: this many, or one more (room allowing)
  EXTRA_TREES: 8, // most new trees that can sprout on the home island over time
  SAPLING_CHANCE: 0.6, // chance a sapling sprouts at sunrise (it grows into a tree by the next sunrise)
  RARE_CHANCE: 0.35, // chance a glimmer rock (crystal) turns up at home at sunrise; gone by the next one
  HEARTS: 5, // your hearts
  PINCH: 1, // hearts a crab pinch takes
  SAFE: 1.1, // seconds after a pinch when nothing can hurt you again
  HEAL_WAIT: 4, // seconds after the last pinch before hearts start coming back
  HEAL_EVERY: 8, // ...then one heart back every this many seconds, while no crab is cross with you
  KO_SHARE: 0.25, // when you faint, this share of each stack (rounded down, at most KO_MOST) stays where you fell
  KO_MOST: 10,
  HOLD: 0.33, // long press to pick up a stack and drag it, seconds
  RIDE: 9.6, // riding speed on your unicorn, units per second (walking is SPEED)
  UNI_R: 0.5, // your unicorn's half-width (still fits through every one-tile gap)
  LEAP_TILES: 3, // the widest water a unicorn can leap, in tiles
  LEAP_TIME: 0.8, // seconds in the air
  PUSH: 0.22, // ride straight at the water this long and your unicorn leaps by itself
  NAME_MAX: 14, // letters in your unicorn's name
  FLINT_CHANCE: 0.14, // chance a hit on any rock also knocks loose a flint
  FLINT_SURE: 8, // ...and a flint is sure by this many hits without one, so it never feels stuck
  COOK_MAX: 10, // most things waiting on one campfire
  HEAL_FOOD: 2, // hearts a cooked crab gives back
  TEA_TIME: 60, // seconds a starflower tea makes your unicorn gallop faster
  TEA_MAX: 180, // ...a few cups add up, to this many seconds at most
  TEA_FAST: 1.35, // how much faster it gallops
  FUEL_LOGS: 3, // logs that keep a campfire burning for one game day
  BURN: DAY, // 3 logs burn one game day (Brandon's pick)
  BURN_MAX: 3 * DAY, // tend it ahead: up to 3 days of logs at once
  BOG_DAY: 2, // Bogdogs on Pebble Rock by day: 1 or 2, picked by the game day
  BOG_NIGHT: 4, // ...and this many at night (the extras come out at dusk and slink home at sunrise)
  BOG_SEE: 4, // a Bogdog that sees you this many tiles away (or closer) charges
  BOG_LOSE: 7, // ...and gives up when you get this far away
  BOG_CALM: 3, // Bogdogs keep this many tiles from the dock, so you always land in peace
  BOG_HP: 7, // bonks with your paws (claw gloves bonk for 2, so 4 of those)
  BOG_BACK: 60, // seconds until a beaten Bogdog is replaced by a new one
  BITE: 1, // hearts a Bogdog bite takes
  FANG_CHANCE: 0.2, // a Bogdog drops its big fang about 1 time in 5
  HEAL_BOG: 3, // hearts a bog roast gives back
  MEET_TILES: 6, // a creature this close counts as met (it goes in your bestiary)
  // Half hearts and armor. Damage counts in half hearts (0.5 steps), so 1.5 is a heart and a half
  PINCH_BIG: 1.5, // a big pinch: a heart and a half (Brandon: crabs 1 to 1.5 hearts naked)
  PINCH_BIG_CHANCE: 0.35, // about 1 pinch in 3 is a big one
  MIN_HIT: 0.5, // armor never takes a hit below half a heart
  SHELL_BLOCK: 0.5, // crab shell armor takes half a heart off every hit...
  SHELL_DUR: 15, // ...for this many hits, then it's cracked until you fix it
  ARMOR_LOW: 4, // a tip when this many hits are left
  SHELL_FIX: 2, // cracked shells that fix crab shell armor at the workbench
  // The opening: you lie facedown on the beach while little birds poke about, and a tap only wakes you
  // once WAKE_LOCK seconds have gone by (Brandon, Dec 20). The birds fly off when you wake.
  WAKE_LOCK: 3, // seconds a new island ignores taps before one wakes you
  WAKE_BIRDS: 3, // little birds on the beach by you; the first one pecks at your head
  BIRD_PECK: 0.75, // seconds from one peck to the next (the ones on the sand take longer between pecks)
  PECK_TIME: 0.3, // seconds one peck takes, eased down and back up
  BIRD_FLEE: 1.6, // seconds the birds take to fly off and vanish
  BIRD_SIZE: 1.7, // how big the birds are drawn (1: about a third of your height standing)
  PECK_TILT: 1.0, // how far a bird on the sand pitches forward to peck it, radians
  PECK_TILT_BACK: 0.24, // ...and the one on your back, pecking the back of your head: only a small lean
  // While you lie there the camera comes in close and low on your head, so the pecking shows (Brandon, Dec 20);
  // on the waking tap it eases back to the normal walking camera
  WAKE_CAM_UP: 3.8, // camera height above you
  WAKE_CAM_BACK: 5.3, // ...and how far toward the screen (the normal camera is 11.5 and 11.5)
  WAKE_CAM_AHEAD: 0.6, // it looks at this far ahead of your middle, toward your head
  SURF_TIME: 1.2, // seconds a crab takes to scuttle up out of the surf at the end of the opening
  SURF_GAP: 0.4, // seconds between one crab and the next coming out of the surf
  SURF_OUT: 1.6, // how far out in the sea (tiles) each one starts
  HAND_TIME: 0.55, // seconds a handed-over item takes to arc from the giver to you (then the New item card)
  GEARED_WAIT: 0.8, // seconds you see your axe land in its gear slot before the Gear page closes and he talks
  TOOL_CARRY_TILT: 0.5, // radians the tool in your hand tips up and forward while you carry it (head off the ground)
  TOOL_SWING_TILT: 0.785, // radians it tips down to while you swing it (the old fixed angle, a quarter turn / 2)
  TOOL_TILT_EASE: 14, // how fast it moves between the two (higher is quicker)
  DOUBLE_TAP: 0.4, // seconds after a tap puts a tool on when a second tap on the same slot is part of a double-tap
  WAKE_CAM_EASE: 1.4, // how fast it eases back once you wake (higher is quicker)
  // build mode (tap to place): the camera pulls back over the marker; pinch or the wheel zooms it (x this)
  BUILD_CAM_UP: 19,
  BUILD_CAM_BACK: 15,
  BUILD_ZOOM_MIN: 0.55,
  BUILD_ZOOM_MAX: 1.7,
  LOOK_FACE: 0.8, // picking your look: the size of the head (with hair) the camera frames, in metres
  LOOK_FILL: 0.85, // and how much of the screen above the picker it fills (so the whole face, mouth too, shows)
  LOOK_CAM_UP: 0.05, // standing (from the Menu): how far it looks down at you (a slope: up per metre across)
  LOOK_CAM_ABOVE: 0.45, // lying on the sand: how far above your face it comes in from (a slope)
  LOOK_CAM_ROLL: 0.6, // and how far it rolls with your head (0 level, 1 your face upright)
  // The seeds the day's picks hash from (the same game day always gives the same island). Changing one
  // reshuffles every island's daily layout, so they live here, not in code.
  ROCK_SEED: [7919, 13] as [number, number],
  MORNING_SEED: [4111, 77] as [number, number],
};
