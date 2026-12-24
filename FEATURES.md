# What you can do in Going Overboard

What a player can actually do in the game right now, grouped by system. It's written from the code, so it
says what's in the game, not what's planned (plans live in Notion). Every PR that adds, changes or removes
something a player can do updates this file in the same change (see AGENTS.md).

Numbers (costs, caps, timings) live in `src/data/`; this file names them only where they help.

## The opening

- The opening plays like a little film: no controls on screen while you lie on the beach and pick your look,
  just letterbox bars, a lens flare off a low sun that drifts as the camera moves, glints on the water and a
  blink when you wake. Once you're up, the bars slide away and the controls ease in. A saved island has its
  controls from the start.
- Wash up facedown on the home island's beach with nothing at all. Little birds poke about, one pecking the
  back of your head. Taps do nothing for the first 3 seconds, then a tap wakes you.
- Get up slowly: turn your head to the camera and shake it in the sand (that scares the birds off), push up
  onto hands and knees (knees and shins on the sand), cough up sand, stand.
- On a brand new island, still lying there with your cheek on the sand, the camera closes in on your face and
  you pick your look before you get up: skin tone, hair style (bun, short, bob, pigtails) and colour, eyes, nose
  and mouth. The picker is a short panel: a row of tabs (Skin, Hair, Eyes, Nose, Mouth) and the choices for the
  tab you're on; your whole face shows above it. Each pick shows on your face at once, with a little head shake.
- John Owliver flies in and says hello. He tosses you the red fire axe (a New item card shows it).
- The tutorial pointer rings the quick bar while he talks about it, then the Gear button while he tells you
  to tap it. Tapping Gear then ends the talk and opens the Gear page.
- On the Gear page the pointer shows the fire axe in your bar, then the Axe slot once you lift it. Tap or
  double-tap the axe, or hold and drag it, to put it on.
- He explains that tools come out by themselves, then gives the first job: chop down a tree.
- Chop the tree: he hands you the phone and the ice pick (each with a New item card).
- Then the crabs scuttle up out of the surf, he has a word about them, and flies home by the workbench.
- No crabs come out on the home island until the opening is done.
- Only a brand new island (or Start over) starts with the opening; saves part way through pick it back up.

## The home island

- Bigger than it was (half again as much land north of the river). Its ground is fixed, but every new island
  lays out its own trees (groves of green or blossom trees, and lone ones), rock piles and flower patches on
  the grid from the island's seed, with each tree its own size and turn. The save keeps the seed, so the
  island stays the same. Nothing ever walls a spot off or blocks the way to the dock; the start, the workbench
  and the river bank stay clear, and a couple of trees stand near the start.
- Where you wash up there's always a little 3x3 open patch; trees and rocks stand round it as anywhere else.
  The two rows just past it toward the camera hold only low things (3 to 5 stumps, saplings and rocks, by the
  island's seed), so the close-up on the sand stays clear and that ground still needs clearing for a plaza.

## The plaza

- A while after the opening, Owliver comes over with the plaza sign and the Shovelboard (a New item card shows
  each), explains that a plaza needs clear ground (chop the trees, mine the rocks out, dig up the stumps), and
  a quest pill says to put up the plaza sign. Lose either and he hands you a spare when you chat.
- Pick the sign in build mode and the plaza's whole 5x5 square shows on the grid round the marker: green tiles
  are clear, red ones have something in the way (a tree, a stump, a rock with stone left, something you
  built, the workbench, water or the dock). Tapping to place says what's in the way.
- Mined-out rocks count as clear: the paving covers them for good. Stumps have to be dug up.
- Put the sign up and the square turns to paving round it. Owliver comes over to admire it.
- Nothing else can be built on the plaza, and nothing grows on it (no sunrise saplings or glimmer rocks).
- Pick the sign back up to move the plaza. It saves.
- Your unicorn and new castaways wait until the plaza is up.

## Moving about

- Walk by dragging on the left side of the screen (or WASD / arrow keys). One action button does whatever is
  in front of you.
- Trees in the way between the camera and you (or your unicorn, Owliver or another castaway, a crab, a flower, a
  drop) fade see-through, the opening included.
- Sail from the dock to Pebble Rock and back: the boat sails off screen and arrives at the other island.
- Ride your unicorn (below).

## Your quick bar and items

- A 5-slot quick bar along the bottom. Stacks have caps (bulk like wood and stone 50, rare 20, creature drops
  10, cooked food 5, tools, gear and whole shells 1). No weight.
- Tap a slot to see what it is; tap something placeable to start building with it; tap food to eat it; tap a
  tool to put it on.
- Long-press a stack (about a third of a second) to lift it, then drag it:
  - onto another slot in your bar, a chest or your gear to move, top up or swap it;
  - onto the ground to drop it there (pick it back up later);
  - into the sea to toss it ("Return from whence you came..."). The sea washes each tossed stack back up on
    your home beach once, at the next sunrise.
- A full bar: things you'd pick up wait on the ground until you make room.
- Anyone handing you something checks it fits first. If your bar is full, they wait and tell you to make room
  (Owliver: "Your pockets are bursting..."), and the pointer shows you how to drop something.

## Gear (tools on your body)

- Each tool you hold is the same shape as its icon: the fire axe has a red head, a steel edge and a pick spike;
  the sturdy axe a stone head with a crystal stud; the ice pick, laughably small, a stubby wooden grip with one thin round steel spike, held like a dagger; claw gloves are crab
  pincers; the Shovelboard a striped cue with a blue scoop. You carry a tool tipped up in front of you, clear
  of the ground, and it tips down to swing.

- Five gear slots: Axe, Pickaxe, Weapon, Armor, Shovel. Walk up to something (a stump too) and the right tool
  comes out by itself.
- Open Gear (top right) to put tools on or take them off: tap or double-tap a tool in your bar, hold and drag
  it to its slot, or tap a gear slot to take a tool off.
- No weapon means you bonk with your paws. Claw gloves hit harder.
- Crab shell armor takes half a heart off each hit, wears down, cracks, and is fixed at the workbench with
  cracked shells. Gear shows on your character.

## Gathering

- Chop trees for wood (the sturdy axe takes fewer hits). Felled trees leave stumps, which grow back into trees
  after a whole game day.
- Dig up a stump or a sapling with the Shovelboard (a shuffleboard cue with a scoop taped on): tap at it and
  stay put for about 4.5 seconds. Walk away and it stops, nothing lost. What you dig up is gone for good and its
  tile is clear.
- A reload keeps the island as you left it: trees you felled stay stumps (on their own clock), what you dug up
  stays gone, and mined rocks stay mined until the next sunrise.
- Mine rocks for stone, sometimes crystal; any rock hit has a small chance of flint.
- Drops (logs, stones, crystals, shells, creature drops) fly out and come to you when you walk over them.
- Pick starflowers in Starflower Meadow, across the river.
- At each sunrise on the home island: shells wash up on the beach, sometimes a sapling sprouts (a tree by the
  next sunrise), sometimes a glimmer rock with crystal turns up (gone by the next sunrise).

## Crafting and building

- The workbench crafts by tab (Tools, Outdoor, Home, Unicorn): sturdy axe, claw gloves, crab shell armor,
  fence, crystal lamp, campfire, shell chest, bed, flower crown (for your unicorn), and a castaway's gift
  (the throne) while they're asking for it.
- Build mode (home island only) is tap to place: she stands still and the camera pulls back over a marker
  with a ghost of what you're placing. Tap a tile to move the marker there, drag the ghost to slide it along,
  drag anywhere else to look around, and pinch (or the mouse wheel) to zoom. On a keyboard, the arrow keys or
  WASD step it a tile. The action button places on the marker's tile (Place) or picks up what's there (Pick
  up); Done (or B) leaves build mode. The marker starts on the tile in front of you.
- Fences block. Crystal lamps light the night. The shell chest holds 10 stacks (tap to move a stack across,
  quick stack puts away anything it already holds). The bed sleeps you through the night.

## The campfire and food

- Light a campfire with flint; logs keep it burning for a while each.
- Cook crab meat and bog meat, brew starflower tea; things cook one at a time and hop off the fire to you.
- Hang raw hide by the fire to dry it into leather.
- Eat from the bar: cooked crab and bog roast give hearts back; starflower tea makes your unicorn gallop
  faster (its time only counts down while you ride). No hunger.

## Hearts, fainting and sleep

- Five hearts. Hits take whole or half hearts; away from danger they come back one at a time.
- At none you faint and wake at home (beside your bed if you have one). A little of each stack stays where you
  fell, sparkling, to go back for. Gear is never lost.
- Sleep in your bed to skip the night and fill your hearts.

## Creatures

- Clacker crabs on the home beach: they scuttle sideways, clack when you're close and pinch if you get closer.
  Bonk them for crab meat, a shell (whole or cracked) and sometimes a claw. Beaten ones come back later.
- Bogdogs on Pebble Rock: grumpy swamp wolves, more at night (glowing eyes). Bonk them for raw hide, bog meat
  and, rarely, a fang.
- Hit pips show how many more hits something needs. Creatures leave you alone while you ride your unicorn.
- The bestiary (pause Menu) shows every creature you've met: the model, a funny line, where and when it shows
  up, what it drops, and how many you've met and bonked.

## Your unicorn

- It waits across the river in Starflower Meadow. Once the plaza is up, it comes to say hi and you name it.
- Walk up and tap to hop on, steer with the same stick (much faster), tap to hop off.
- Ride at the river (or tap the rainbow) to leap across. The Call button brings it to you on the home island.

## Castaways

- John Owliver is your guide: he lives by the workbench, and you can walk up and chat any time.
- Castaways talk in speech bubbles that type out. Tap the bubble (or the action button, or Space) to finish a
  line, and again for the next; a tap anywhere else on the island does nothing while they talk. When they hand
  you something, the line stays up until you tap, then they toss it over and its New item card shows. They turn
  to face you when you talk, and both of you cheat a little toward the camera.
- Emperor Payne Gwenn belly-slides out of the sea once you have the phone, have bonked a crab and the plaza is
  up. Owliver
  brings the news. Talk to him for his ask (a throne, at the workbench's Home tab), bring it, and he moves in:
  builds a hut and sits on his throne out front, getting up for a stroll now and then.

## The phone

- Tasks: 5 daily tasks that refill forever. Finish one in the world, then tap it to collect Horseshoes. The
  first 5 each game day pay double.
- Goals: long counts with 4 stamps each (Lumberjack, Rock Hound, Crab Wrangler, Maker, Rainbow Leaper,
  Starflower Picker, Camp Cook).
- Horseshoes are the money.

## Day and night

- A game-day clock with a sun and moon. Nights are dark; lamps, campfires and the unicorn's horn glow.
- Everything that changes daily runs on the game day, never the real date.

## Menu, tips and saving

- The pause Menu: sound on or off, your look (change it any time), the bestiary, show tips again, and Start
  over (a brand new island, which asks for your look again).
- First-time tips show once each, at a quiet moment; tap one to hide it.
- Autosave to this phone every few seconds when something changed, and when you leave. A save that doesn't
  fit the game is discarded and logged.
- The item gallery: open the game with `?gallery` on the address (or `#gallery`) to see every item's picture
  big, in solid black and small, every face part and hair style, every action button, and each tool as you hold it, turning. For checking art.
- A hidden grown-ups' menu (a corner tap pattern) sends playtest logs and shows a code to quote.
