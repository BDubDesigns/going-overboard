import { gestureProblems } from '@qcfailed/kit/debug-menu/gesture';
import { z } from 'zod';
import { gameDataShape, type GameData } from './schema';

type Path = (string | number)[];

/**
 * Checks across data files that one field's schema can't: references point at things that exist,
 * and numbers that depend on each other agree.
 */
function checkConsistency(data: GameData, ctx: z.RefinementCtx): void {
  const issue = (path: Path, message: string): void => {
    ctx.addIssue({ code: 'custom', path, message });
  };
  const { items, catalog, recipes, cats, cook, cooks, gear, sockets } = data.items;
  const isItem = (id: string): boolean => id in items;
  const needItem = (path: Path, id: string): void => {
    if (!isItem(id)) issue(path, `"${id}" isn't in items`);
  };
  const C = data.tuning;

  // Items: a stack cap from a tier or its own cap; gear goes in a real gear slot.
  for (const [id, it] of Object.entries(items)) {
    if (it.tier === undefined && it.cap === undefined)
      issue(['items', 'items', id], 'needs a tier or a cap');
    if (it.fit) {
      const all = new Set(Object.values(sockets).flat());
      for (const socket of Object.keys(it.fit)) {
        if (!all.has(socket))
          issue(['items', 'items', id, 'fit', socket], `no rig has a "${socket}" socket`);
      }
    }
  }
  // The catalog: every entry is an item, its costs are items, and its tab exists (or falls back to Home).
  for (const [id, entry] of Object.entries(catalog)) {
    needItem(['items', 'catalog', id], id);
    for (const k of Object.keys(entry.cost)) needItem(['items', 'catalog', id, 'cost', k], k);
    for (const k of Object.keys(entry.fix ?? {})) needItem(['items', 'catalog', id, 'fix', k], k);
    if (entry.kind === 'tool' && !items[id]?.gear)
      issue(['items', 'catalog', id], 'a tool needs a gear slot in items');
    if (entry.kind === 'place' && entry.block === undefined)
      issue(['items', 'catalog', id], 'a placed thing needs a block');
  }
  recipes.forEach((id, i) => {
    if (!(id in catalog)) issue(['items', 'recipes', i], `"${id}" isn't in the catalog`);
  });
  if (!cats.some((c) => c.id === 'home'))
    issue(['items', 'cats'], 'the Home tab catches every item with no tab');
  if (gear.length !== new Set(gear.map((g) => g.id)).size)
    issue(['items', 'gear'], 'gear slots must be unique');
  for (const [id, row] of Object.entries(cook)) {
    needItem(['items', 'cook', id], id);
    for (const k of Object.keys(row.from)) needItem(['items', 'cook', id, 'from', k], k);
  }
  cooks.forEach((id, i) => {
    if (!(id in cook)) issue(['items', 'cooks', i], `"${id}" isn't a cook row`);
  });

  // Creatures: drops are items, the bestiary lists real ones, and each counts as a phone event.
  const { creatures, creatureIds } = data.creatures;
  for (const [id, def] of Object.entries(creatures)) {
    def.drops.forEach((d, i) => {
      needItem(['creatures', 'creatures', id, 'drops', i, 'id'], d.id);
      if (d.or !== undefined) needItem(['creatures', 'creatures', id, 'drops', i, 'or'], d.or);
      if (d.or !== undefined && d.chance === undefined)
        issue(['creatures', 'creatures', id, 'drops', i], '`or` needs a chance');
    });
    if (!data.quests.events.includes(def.ev))
      issue(['creatures', 'creatures', id, 'ev'], `"${def.ev}" isn't a phone event`);
    const day = def.count.day;
    if (Array.isArray(day) && day[0] > day[1])
      issue(['creatures', 'creatures', id, 'count', 'day'], 'low above high');
  }
  creatureIds.forEach((id, i) => {
    if (!(id in creatures)) issue(['creatures', 'creatureIds', i], `"${id}" isn't a creature`);
  });

  // Getting up off the beach: keys in time order from 0, ending upright, all before control comes back.
  const { wake } = data;
  wake.keys.forEach((k, i) => {
    const prev = wake.keys[i - 1];
    if (i === 0 ? k.t !== 0 : prev !== undefined && k.t <= prev.t)
      issue(['wake', 'keys', i, 't'], 'keys start at 0 and go forward in time');
  });
  const end = wake.keys[wake.keys.length - 1];
  if (
    end &&
    (end.lean !== 0 ||
      end.y !== 0 ||
      end.arms !== 0 ||
      end.legs !== 0 ||
      end.knees !== 0 ||
      end.spread !== 0 ||
      end.turn !== 0)
  )
    issue(['wake', 'keys'], 'the last pose is standing upright (all zeros)');
  if (end && end.t > wake.doneAt)
    issue(['wake', 'doneAt'], 'control comes back after the last pose');
  if (wake.shake.at + wake.shake.secs > wake.doneAt)
    issue(['wake', 'shake'], 'the shake ends before control comes back');

  if (end && wake.edit.at >= end.t)
    issue(['wake', 'edit', 'at'], 'you pick your look before you stand up');

  // Your look: the starting look names real options, ids are unique, and shapes use palette colours.
  const { avatar } = data;
  const lists = {
    skin: avatar.skins,
    hair: avatar.hairs,
    hairColor: avatar.hairColors,
    eyes: avatar.eyes,
    nose: avatar.noses,
    mouth: avatar.mouths,
  } as const;
  for (const [k, list] of Object.entries(lists)) {
    const ids = list.map((o) => o.id);
    if (new Set(ids).size !== ids.length) issue(['avatar', k], 'ids repeat');
    if (!ids.includes(avatar.start[k as keyof typeof lists]))
      issue(['avatar', 'start', k], `no ${k} "${avatar.start[k as keyof typeof lists]}"`);
  }
  // The plaza: its sign is something you put up, and the square has a middle tile.
  if (data.items.catalog[data.plaza.sign]?.kind !== 'place')
    issue(['plaza', 'sign'], `"${data.plaza.sign}" isn't something you put up`);
  if (data.plaza.size % 2 !== 1)
    issue(['plaza', 'size'], 'the plaza needs a middle tile (an odd size)');
  if (data.plaza.give >= data.plaza.ask.length) issue(['plaza', 'give'], 'no such line');
  if (data.plaza.shovel >= data.plaza.ask.length) issue(['plaza', 'shovel'], 'no such line');

  const onTabs = avatar.tabs.flatMap((t) => t.parts.map((r) => r.part));
  for (const k of Object.keys(lists))
    if (onTabs.filter((p) => p === k).length !== 1)
      issue(['avatar', 'tabs'], `${k} has to be on exactly one tab`);
  for (const part of ['eyes', 'noses', 'mouths'] as const)
    avatar[part].forEach((o, i) => {
      o.shapes.forEach((sh, j) => {
        if (sh.color !== 'skinShade' && !(sh.color in data.look.palette))
          issue(['avatar', part, i, 'shapes', j, 'color'], `no palette colour "${sh.color}"`);
      });
    });

  // Castaways: exactly one guide comes first; gaits, quest gifts and crossovers are real.
  const { castaways, gaits } = data.castaways;
  const firsts = Object.entries(castaways).filter(([, c]) => c.first);
  if (firsts.length !== 1)
    issue(['castaways', 'castaways'], 'exactly one castaway is `first` (the guide)');
  for (const [id, c] of Object.entries(castaways)) {
    if (!(c.body.walk in gaits))
      issue(['castaways', 'castaways', id, 'body', 'walk'], `no "${c.body.walk}" gait`);
    if (c.first && (!c.reward || c.gift === undefined || c.gift >= c.reward.length))
      issue(
        ['castaways', 'castaways', id],
        'the guide needs reward lines and a gift line within them',
      );
    for (const part of ['hello', 'reward'] as const) {
      const g = c.gives?.[part];
      if (!g) continue;
      if (g.line >= (c[part]?.length ?? 0))
        issue(
          ['castaways', 'castaways', id, 'gives', part, 'line'],
          `no line ${g.line} in ${part}`,
        );
      if (!items[g.item]?.gear)
        issue(['castaways', 'castaways', id, 'gives', part, 'item'], `"${g.item}" isn't gear`);
    }
    for (const part of ['hello', 'reward'] as const) {
      for (const [k, pt] of (c.points?.[part] ?? []).entries()) {
        if (pt.line >= (c[part]?.length ?? 0))
          issue(
            ['castaways', 'castaways', id, 'points', part, k, 'line'],
            `no line ${pt.line} in ${part}`,
          );
        if (!data.tutorial.steps[pt.step])
          issue(
            ['castaways', 'castaways', id, 'points', part, k, 'step'],
            `no tutorial step "${pt.step}"`,
          );
      }
    }
    if (!c.first && (!c.friend || !c.quests || !c.ask || !c.thanks))
      issue(
        ['castaways', 'castaways', id],
        'a castaway who moves in needs friend tiers, quests, ask and thanks lines',
      );
    for (const [qid, q] of Object.entries(c.quests ?? {})) {
      needItem(['castaways', 'castaways', id, 'quests', qid, 'give'], q.give);
      if (q.recipe !== undefined && !(q.recipe in catalog))
        issue(
          ['castaways', 'castaways', id, 'quests', qid, 'recipe'],
          `"${q.recipe}" isn't in the catalog`,
        );
    }
    for (const other of Object.keys(c.cross ?? {})) {
      if (!(other in castaways))
        issue(['castaways', 'castaways', id, 'cross', other], `"${other}" isn't a castaway`);
    }
    for (const k of Object.keys(c.gate?.counts ?? {})) {
      if (!data.quests.events.includes(k))
        issue(['castaways', 'castaways', id, 'gate', 'counts', k], `"${k}" isn't a phone event`);
    }
  }

  // The phone: tasks and goals count real events.
  data.quests.tasks.forEach((t, i) => {
    if (!data.quests.events.includes(t.k))
      issue(['quests', 'tasks', i, 'k'], `"${t.k}" isn't a phone event`);
    if (t.lo > t.hi) issue(['quests', 'tasks', i], 'lo above hi');
  });
  data.quests.goals.forEach((g, i) => {
    if (!data.quests.events.includes(g.ev))
      issue(['quests', 'goals', i, 'ev'], `"${g.ev}" isn't a phone event`);
    if (g.at.length > data.quests.goalPay.length)
      issue(['quests', 'goals', i, 'at'], 'more tiers than goalPay pays');
  });

  // Time and tuning that depend on each other.
  if (C.SUN >= C.DAY) issue(['tuning', 'SUN'], 'sunlight must be shorter than the day');
  if (C.START_T >= C.SUN) issue(['tuning', 'START_T'], 'a new game starts in daylight');
  if (C.BURN_MAX < C.BURN) issue(['tuning', 'BURN_MAX'], 'at least one day of logs fits');
  if (C.CRAB_ANGRY > C.CRAB_WARN)
    issue(['tuning', 'CRAB_ANGRY'], 'a crab warns before it gets cross');
  if (C.BOG_SEE > C.BOG_LOSE)
    issue(['tuning', 'BOG_SEE'], 'a Bogdog gives up further away than it notices');

  // The islands: rectangular maps whose characters all have a meaning.
  for (const [name, rows] of Object.entries(data.world.maps)) {
    const w = rows[0]?.length ?? 0;
    rows.forEach((row, r) => {
      if (row.length !== w)
        issue(['world', 'maps', name, r], `row is ${row.length} wide, not ${w}`);
      for (const ch of row) {
        if (!(ch in data.world.ground) && !'~Br'.includes(ch))
          issue(['world', 'maps', name, r], `unknown tile "${ch}"`);
      }
    });
  }

  // The grown-ups' menu: a corner pattern a child won't hit by accident.
  for (const problem of gestureProblems(data.logs.gesture)) issue(['logs', 'gesture'], problem);
}

const gameDataSchema = gameDataShape.superRefine(checkConsistency);

export class GameDataError extends Error {
  override name = 'GameDataError';
}

/** Validates raw game data. Bad data throws with every problem listed, so it fails loudly at startup. */
export function parseGameData(raw: unknown): GameData {
  const result = gameDataSchema.safeParse(raw);
  if (!result.success) {
    throw new GameDataError(`Game data is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
