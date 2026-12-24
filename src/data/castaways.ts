import type { GameDataInput } from './schema';
/* Castaways: everyone on these islands came ashore from the same cruise (it hit an iceberg; nobody was hurt).
   Each castaway is one entry: their lines, what they look like and how they move (`body`), when they can turn
   up (`gate`), what they ask for (`quests`) and their friendship track (`friend`). The view has one shared
   brain for all of them and a builder per body kind; the body's gait does the moving look.
   Owliver is `first`: he's your guide and is here from the start. The rest wash up one at a time, in random
   order, and only once their gate is open, so whoever turns up always has a quest you can do. Crossover
   lines (`cross.<other>`) only play once that other castaway has arrived; each backstory stands alone.
   In lines, `{act}` becomes how you act on this device and `{dir}` a beach (north, south, east, west). */

/** How a body moves: bob height, steps per second, side-to-side tilt. */
export const gaits: GameDataInput['castaways']['gaits'] = {
  hop: { bob: 0.6, rate: 2.6, tilt: 0 }, // quick little bounces (Owliver on the ground)
  waddle: { bob: 0.08, rate: 1.7, tilt: 0.17 }, // side to side, a step each tilt (penguins)
  walk: { bob: 0.06, rate: 2.0, tilt: 0.03 },
  fly: { bob: 0, rate: 7, tilt: 0 }, // wings flapping, for long trips
};

export const castaways: GameDataInput['castaways']['castaways'] = {
  owliver: {
    name: 'John Owliver',
    look: 'owl',
    first: true,
    body: {
      kind: 'owl',
      r: 0.36,
      walk: 'hop',
      speed: 2.4,
      fly: true,
      flyAt: 3.2,
      talkY: 3.3,
      voice: 'hoot',
    },
    hello: [
      "Oh good, you're awake. That bird was about to nest in your hair.",
      'John Owliver. Fellow castaway, formerly of the RMS Gigantic. Now the RMS Gigantics. Plural.',
      'Nobody got hurt. Pool noodles everywhere. But the ship is now two ships, and that is not what the brochure said.',
      `You washed up with nothing. Here: this was behind glass marked "Break in case of emergency." I think this counts. I'd do it myself, but, well. Wings.`,
      "See the row of boxes along the bottom? That's your quick bar. Everything you carry lives down there.",
      "But a tool in your bar is just luggage. You have to put it on. Tap Gear, up top. I'll wait. I'm good at waiting.",
    ],
    geared: [
      'There you go. Armed and only slightly dangerous.',
      "Here's the trick: you never pick a tool. Walk up to a tree and the axe button pops up by itself. A rock, the pickaxe. A crab, your paws. Very polite island.",
      "Now let's take it for a test swing: walk up to a tree and {act}.",
    ],
    nudge: [
      "A tree. Any tree. Tall, green, very much not an iceberg. I'll wait.",
      'Walk up to a tree and {act}. Trees are famously bad at running away.',
    ],
    reward: [
      "Look at that. Logs! You're basically an economy now.",
      'Here. This washed up with the deck chairs. A phone! It still works, which is more than I can say for the ship.',
      "And the ice pick from the ship's bar. It's bad at rocks. Rocks are just very confident ice.",
      "Tasks and Goals live in there. Do them and you get Horseshoes. Why horseshoes? I don't make the rules. Well. I do now, apparently.",
      "I'll be by the workbench, reading the news. It's all about us. Go explore.",
    ],
    /** The reward line that hands you the phone. */
    gift: 1,
    /** You wash up with nothing: he hands you the fire axe while saying hello (into your quick bar, and you
        put it on yourself on the Gear page), and the ice pick with the phone (straight on). */
    gives: {
      hello: { line: 3, item: 'axe', to: 'bar' },
      reward: { line: 2, item: 'pick', to: 'gear' },
    },
    /** The pointer lands on what he's talking about while he says it (Brandon, Dec 21): the quick bar on
        "See the row of boxes", the Gear button on "Tap Gear, up top". */
    points: {
      hello: [
        { line: 4, step: 'quickBar' },
        { line: 5, step: 'gearButton' },
      ],
    },
    /** A hand-over that won't fit waits, and he says this until you've made room (Brandon, Dec 21). */
    full: [
      "Your pockets are bursting. I'm not handing you anything until you make room. I've seen what happens. Pool noodles everywhere.",
    ],
    /** The crabs come out of the surf once the opening's done. */
    crabs: [
      'Oh. The Clackers are back. They hide in the surf whenever anybody yells about a ship.',
      'They pinch, so bonk them first. They drop shells, meat and the odd claw. Nothing personal. They just really love their beach.',
    ],
    idle: [
      'Breaking news: still on an island. More at sunrise.',
      "I'm keeping a list of everything that went wrong on that cruise. It's on its fourth log.",
      'The buffet had a chocolate fountain. Do you know what it did not have? A lookout.',
      'Somewhere out there is our captain. When I find them, we are going to have a long, calm, very pointed chat.',
      "Have you met the crabs? Very organized. Frankly, I'm a little intimidated.",
      "If you find any more of us washed up, send them my way. I have a welcome speech. It's long.",
      "Tonight's top story: a sandwich washed up. Nobody knows whose it is. Nobody is eating it.",
    ],
    cross: {
      payne: {
        news: [
          "Breaking news: another castaway washed up on the {dir} beach. A penguin. He says he's an emperor.",
          "He asked me to bow. I nodded. That's the most an owl can do. Go say hi before he declares war on the tide.",
        ],
        idle: [
          "The Emperor asked what my kingdom is. I said the news. He said that's not a kingdom. He's never read the comments.",
          'Payne Gwenn wants a royal newspaper. Front page every day: him. Sports section: also him.',
        ],
      },
    },
  },
  payne: {
    name: 'Emperor Payne Gwenn',
    short: 'the Emperor',
    look: 'penguin',
    body: {
      kind: 'penguin',
      r: 0.4,
      walk: 'waddle',
      speed: 1.2,
      fly: false,
      talkY: 4.05,
      voice: 'honk',
    },
    // turns up once you have the phone and have bonked a crab (so you know where shells come from)
    gate: { phone: true, plaza: true, counts: { crab: 1 } }, // once the plaza is up (Brandon, Dec 21: he came too early)
    hello: [
      'Ah. A peasant. Good. Bow if you must, but quickly. I am very busy being shipwrecked.',
      'I am Emperor Payne Gwenn. Sovereign of the Southern Ice Shelf, Keeper of the Royal Fish, owner of one wet cape.',
      'Back home I have a palace. Made of ice, obviously. Very cool. Here I have sand. In everything.',
      'I booked the Royal Suite on that cruise. The Royal Suite is now a reef.',
    ],
    ask: [
      'Now. I will not live on this island in a hole, like some sort of puffin.',
      'An emperor needs a throne. Make me one at that workbench of yours. Wood, stone, and a few shells for sparkle.',
      "Bring it to me and I shall consider moving in. Consider. That's an emperor thing.",
    ],
    nudge: [
      'Still no throne? I have been standing for hours. Royalty does not stand. Royalty is stood for.',
      'Wood, stone and cracked shells, at the workbench. The plans are in the Home tab. I drew them. In the sand. With my face.',
      "I'm not saying I'm tired. I'm saying my feet have filed a formal complaint.",
    ],
    thanks: [
      'Oh. Oh, this is... adequate. Very adequate. Practically a throne.',
      "Fine. I shall grace your little island with my presence. I'll build the hut myself, so it's done properly.",
    ],
    movedIn: ['There. Payne Gwenn Palace. Smaller than the last one. Warmer, which I hate.'],
    idle: [
      "I ruled eleven thousand penguins. Now I rule one crab. He doesn't listen either.",
      'Royal decree: no fun within ten waddles of my hut. Effective whenever I notice.',
      'The sun here is ridiculous. Back home it had the decency to leave for half the year.',
      "I don't do quests. I issue them. There's a difference, and it's a crown.",
      "My crown shrank in the salt water. Don't look at it. Look at my face. My regal face.",
      'You may approach the throne. Not that close.',
      "Cozy. That's what you call a kingdom when it's small.",
      "I'm not cold. I'm just ice-olated from my people.",
      'Anyone can walk. It takes centuries of breeding to waddle like this.',
    ],
    cross: {
      owliver: {
        idle: [
          "That owl reads me the news every morning. I asked him to bow first. He says owls don't bend that way.",
          "The owl says he's a journalist. I say he's a bird in glasses. We are both right, and I am more right.",
        ],
      },
    },
    // `give`: bring him this; `recipe` opens at the workbench while it's open; `then`: what happens when
    // it's done ('hut': he moves in and builds his hut)
    quests: {
      throne: {
        give: 'throne',
        recipe: 'throne',
        then: 'hut',
        pill: 'A throne for the Emperor',
        icon: 'throne',
      },
    },
    // Each tier is reached in order; only the first (moving in) has content so far. Later: a favourite
    // treat each day raises friendship, backstory quests, and a secret at max level.
    friend: {
      tiers: [
        { id: 'unlock', quest: 'throne' },
        { id: 'treat', treat: null },
        { id: 'story1', quest: null },
        { id: 'story2', quest: null },
        { id: 'secret', quest: null },
      ],
    },
  },
};

/** How `{act}` reads on each kind of device, and the beach `{dir}` falls back to. */
export const speech: GameDataInput['castaways']['speech'] = {
  actTouch: 'tap the axe',
  actKeys: 'press Space',
  dirDefault: 'east',
};
