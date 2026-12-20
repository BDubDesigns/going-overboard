import type { GameDataInput } from './schema';
// The islands, one character per tile. North is the top row.
//  ~ water   s sand   g grass   c stone ground   D dock   B boat mooring (water)
//  T tree    R rock (home rocks refill each day)  f flowers   @ start   W workbench
//  r river (water a unicorn can leap)   P blossom tree   Q crystal rock (refills each day)
//  * starflowers (grow only across the river)   U where your unicorn first waits
// The home island grew 10 rows to the south for Starflower Meadow; its old rows keep their places
// in the world (ISLAND_Z in the view), so the layout matches toy 16 tile for tile.

export const maps: GameDataInput['world']['maps'] = {
  home: [
    '~~~~~~~~~~~DB~~~~~~~~~',
    '~~~~~~~~~~~D~~~~~~~~~~',
    '~~~~~~~sssssssss~~~~~~',
    '~~~~~ssgggggggggss~~~~',
    '~~~ssggTgggfgggTgss~~~',
    '~~~sggggggggggggggs~~~',
    '~~ssgTgggRgggTgggRgs~~',
    '~~sgggggggggggggggggs~',
    '~~sgRggTggg@gWgTggggs~',
    '~ssgggggggggggggggggs~',
    '~sggTgggfgggTgggRggss~',
    '~sggggggggggggggggss~~',
    '~ssggRggTgggfgggTgs~~~',
    '~~sggggggggggggggss~~~',
    '~~ssggTgggRggTgggs~~~~',
    '~~~sssgggggggggss~~~~~',
    '~~~~~sssssssssss~~~~~~',
    '~~~~~rrrrrrrrrrr~~~~~~',
    '~~~~~rrrrrrrrrrr~~~~~~',
    '~~~~ssggggggggggss~~~~',
    '~~~sggP*gggfgggPggs~~~',
    '~~~sgggggQggg*gggs~~~~',
    '~~sgg*ggggUggggggRs~~~',
    '~~sggggPgggg*gggggs~~~',
    '~~~sgg*gggggggPggs~~~~',
    '~~~~ssggfggPggggss~~~~',
    '~~~~~~ssssssssss~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~',
  ],
  pebble: [
    '~~~~~~~~~~~~~~~~~~',
    '~~~~~~ssssss~~~~~~',
    '~~~~sscccccss~~~~~',
    '~~~sccccTccccs~~~~',
    '~~sccccccccccss~~~',
    '~sscccgggccccccs~~',
    '~scccgTgccccccss~~',
    '~sccccggccccTccs~~',
    '~ssccccccccccccs~~',
    '~~sccccTccccccss~~',
    '~~ssccccccccss~~~~',
    '~~~~sssDsss~~~~~~~',
    '~~~~~~~D~~~~~~~~~~',
    '~~~~~~~DB~~~~~~~~~',
  ],
};

/** Which ground each map character stands on (anything missing is water). */
export const ground: GameDataInput['world']['ground'] = {
  s: 'sand',
  g: 'grass',
  c: 'stone',
  D: 'dock',
  T: 'grass',
  R: 'grass',
  f: 'grass',
  '@': 'grass',
  W: 'grass',
  P: 'grass',
  Q: 'grass',
  '*': 'grass',
  U: 'grass',
};

/** How high each kind of ground stands (world units). */
export const heights: GameDataInput['world']['heights'] = {
  grass: 0.65,
  stone: 0.65,
  sand: 0.5,
  dock: 0.58,
};

/** Your unicorn's name ideas (the first is the default). */
export const unicornNames: GameDataInput['world']['unicornNames'] = [
  'Marshmallow',
  'Clover',
  'Sprinkles',
  'Moonbeam',
  'Pudding',
  'Bluebell',
];
