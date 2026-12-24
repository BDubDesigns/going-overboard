import type { GameDataInput } from './schema';
// The islands, one character per tile. North is the top row.
//  ~ water   s sand   g grass   c stone ground   D dock   B boat mooring (water)
//  T tree    R rock (home rocks refill each day)  f flowers   @ start   W workbench
//  S stump (a tree already felled)   y sapling (a tree by the next sunrise)
//  r river (water a unicorn can leap)   P blossom tree   Q crystal rock (refills each day)
//  * starflowers (grow only across the river)   U where your unicorn first waits
// The home island grew 10 rows to the south for Starflower Meadow, then 8 columns to the east (Dec 21, the
// plaza slice: about half again as much land north of the river). Old tiles keep their places in the world
// (ISLAND_X and ISLAND_Z in the view), so things an old save put down stay where they were.
// North of the river the home map is only ground: its trees, rocks and flowers are laid out per island from
// the island's seed (`wild` below), so every new island is different but stays on the grid.

export const maps: GameDataInput['world']['maps'] = {
  home: [
    '~~~~~~~~~~~DB~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~D~~~~~~~~~~~~~~~~~~',
    '~~~~~~~sssssssss~~~~~~~~~~~~~~',
    '~~~~~ssgggggggggssssssss~~~~~~',
    '~~~ssggggggggggggggggggsss~~~~',
    '~~~sgggggggggggggggggggggss~~~',
    '~~ssggggggggggggggggggggggss~~',
    '~~sggggggggggggggggggggggggs~~',
    '~~sgggggggg@gWgggggggggggggs~~',
    '~ssggggggggggggggggggggggggss~',
    '~sgggggggggggggggggggggggggss~',
    '~sgggggggggggggggggggggggggs~~',
    '~ssgggggggggggggggggggggggss~~',
    '~~sggggggggggggggggggggggss~~~',
    '~~ssggggggggggggggggggggss~~~~',
    '~~~sssgggggggggssssssssss~~~~~',
    '~~~~~sssssssssss~~~~~~~~~~~~~~',
    '~~~~~rrrrrrrrrrr~~~~~~~~~~~~~~',
    '~~~~~rrrrrrrrrrr~~~~~~~~~~~~~~',
    '~~~~ssggggggggggss~~~~~~~~~~~~',
    '~~~sggP*gggfgggPggs~~~~~~~~~~~',
    '~~~sgggggQggg*gggs~~~~~~~~~~~~',
    '~~sgg*ggggUggggggRs~~~~~~~~~~~',
    '~~sggggPgggg*gggggs~~~~~~~~~~~',
    '~~~sgg*gggggggPggs~~~~~~~~~~~~',
    '~~~~ssggfggPggggss~~~~~~~~~~~~',
    '~~~~~~ssssssssss~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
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
  S: 'grass',
  y: 'grass',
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

/** The home island's wild layout north of the river, picked per island from its seed (Brandon, Dec 19: the
 *  layout stays on the grid; what's random is which tiles are filled, the clusters, tree types, and each
 *  tree's size and turn). Groves and rock piles grow around cluster centres; nothing ever walls anything off
 *  or blocks the way to the dock, and the start and workbench keep clear ground round them. */
export const wild: GameDataInput['world']['wild'] = {
  groves: [4, 6], // groves of trees
  groveTrees: [3, 6], // trees in each grove
  groveSpread: 2.6, // how far from its centre a grove's trees stand (tiles)
  pinkGrove: 0.3, // chance a grove is blossom trees
  loneTrees: [3, 6], // single trees dotted about
  rockPiles: [3, 4], // piles of home rocks
  pileRocks: [2, 3], // rocks in each pile
  flowers: [4, 7], // flower patches
  apart: 4, // cluster centres at least this far apart (tiles)
  clear: 2, // tiles kept clear round the start and the workbench
  // open ground round where you wash up, in tiles: a 3x3 patch (Brandon, Dec 21). Trees and rocks stand round it
  // as usual, so a plaza there still needs clearing; one between the camera and you or Owliver goes see-through
  wake: { side: 1, behind: 1, toCamera: 1 },
  // the rows just past the patch toward the camera get only low things (Brandon, Dec 24: a full-size tree there
  // filled the close-up, but a clear 3x5 was far too much open ground): stumps, saplings and rocks, short enough
  // that the close-up stays clear, and all still to be cleared for a plaza. `fill` of those tiles get one each;
  // `stump` and `sapling` are the chances of each (the rest are rocks). Never walls anything off.
  front: { rows: 2, fill: [3, 5], stump: 0.4, sapling: 0.3 },
  nearStart: [2, 5], // at least two trees this near the start (for the first job: chop a tree)
};
