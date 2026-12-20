# Going Overboard

A cozy island game for phones. You wash up facedown on a beach with nothing but an axe and a
pickaxe. Chop, mine and craft; light a campfire, sleep through the night, bonk the crabs; make
friends with the other critters who went overboard, and fill your island with what you make and
what washes up on shore.

It began as **Unicorn Island**, a single-file toy made in the Claude app (toy 16). This repo is
its port into a proper QC Failed game, built from
[game-starter](https://github.com/BDubDesigns/game-starter): the same game, now typed, tested
and deployed on Cloudflare Pages.

## How it's built

- **`src/data`**: every number and every line of text (items, recipes, creatures, castaways,
  quests, tuning, colours), checked by zod at startup, with checks across files
  (`validate.ts`). Bad data fails loudly.
- **`src/core`**: the rules (`rules.ts`), no three.js, and the one save (`save.ts`): kept in
  localStorage, checked on the way in; a save that doesn't fit is discarded and logged.
- **`src/view/legacy/game.js`**: the toy's view (three.js scene, HUD, menus, game loop), ported
  as is and quarantined (not linted or typechecked). Pieces move out into typed modules one at a
  time. It runs on three r187 with the toy's r128 look (no colour management, legacy light
  falloff).
- **Playtest logs** ([qc-kit](https://github.com/BDubDesigns/qc-kit)): actions, rewards, saves
  and failures are logged on the device and sent home from a hidden grown-ups' menu.
- **Tests**: Vitest for the data, the save and the rules; the toy's own play-throughs (the whole
  game in jsdom with a fake renderer) in `tests/play`; Playwright on a Pixel 7 viewport (wake,
  chop, craft, the phone, a save surviving a reload) in `e2e`.

[`AGENTS.md`](AGENTS.md) is how we work on it, for agents and people alike.

## Commands

```bash
npm ci                 # Node version in .node-version
npm run dev            # local dev server
npm run typecheck      # tsc
npm run lint           # eslint (type-aware, strict)
npm run format         # prettier (format:check to check only)
npm test               # vitest: data, rules, save and the play-throughs
npm run build          # production build into dist/
npm run test:e2e       # playwright on a phone viewport (builds and serves dist/)
```

Art and sound are all made in code; the one outside asset (the Fredoka font) is in
[`CREDITS.md`](CREDITS.md).
