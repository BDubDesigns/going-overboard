import { z } from 'zod';
import type { GameData } from '../data';

/* The one save, kept in this phone's localStorage. Every field is optional: Start over writes a save with
   only `opts`, which loads as a brand new island. A save that doesn't fit this shape, or names things the
   data doesn't have (an item, a castaway, a creature), is discarded and logged: no save migrations before
   launch. */

const int = z.number().int();
const nat = int.min(0);
const finite = z.number();
const cell = z.strictObject({ c: int, r: int });
const stack = z.strictObject({ id: z.string().min(1), n: int.positive() });
const slots = z.array(stack.nullable());

export const saveSchema = z
  .object({
    opts: z.strictObject({ sound: z.boolean() }),
    // Defaults below fill what the toy's loader filled for a missing field (never an old format).
    intro: z.strictObject({
      step: z.enum(['wake', 'gear', 'job', 'reward', 'done']).default('wake'),
      guide: z.string().default(''),
      done: z.boolean().default(false),
    }),
    cast: z.record(
      z.string(),
      z.strictObject({
        at: z.enum(['beach', 'quest', 'home']),
        fs: nat.default(0),
        spot: cell.optional(),
        hut: cell.optional(),
      }),
    ),
    tips: z.array(z.string()),
    quests: z.strictObject({
      hs: nat,
      day: int.min(1),
      dayDone: nat,
      tasks: z.array(
        z.strictObject({
          k: z.string(),
          need: z.number().positive(),
          have: z.number().min(0),
          pay: z.number().min(0),
          done: z.boolean(),
          x2: z.boolean(),
        }),
      ),
      counts: z.record(z.string(), z.number().min(0)),
      stamps: z.record(z.string(), nat),
    }),
    dex: z.record(z.string(), z.strictObject({ met: nat, bonked: nat, seen: z.boolean() })),
    bar: slots,
    kit: z.strictObject({
      gear: slots.default([]),
      wear: z.array(z.string()).default([]),
      dur: z.record(z.string(), z.number().min(0)).default({}),
    }),
    hp: z.number().min(0),
    /** Your look (src/data/avatar.ts): an id from each list. */
    look: z.strictObject({
      skin: z.string(),
      hair: z.string(),
      hairColor: z.string(),
      eyes: z.string(),
      nose: z.string(),
      mouth: z.string(),
    }),
    uni: z.strictObject({ met: z.boolean(), name: z.string() }),
    blooms: z.array(nat),
    placed: z.array(
      z.strictObject({
        id: z.string(),
        isl: nat,
        c: int,
        r: int,
        store: slots.optional(),
        cook: z
          .object({
            list: z.array(z.string()),
            fuel: z.number().min(0),
            lit: z.boolean(),
            t: z.number().min(0),
          })
          .optional(),
      }),
    ),
    buffs: z.strictObject({ gallop: z.number().min(0) }),
    flintDry: nat,
    isl: nat,
    /** The home island's seed: its trees, rocks and flowers (src/core/rules.ts homeMap). */
    seed: int.positive(),
    /** What's changed in the home island's wild since its seed laid it out: trees felled, dug up or grown,
        and rocks mined or paved over (so a reload never grows them all back at once). */
    wild: z.strictObject({
      trees: z.array(
        z.strictObject({
          c: int,
          r: int,
          s: z.enum(['gone', 'down', 'young', 'up']),
          t: z.number().min(0).optional(),
        }),
      ),
      rocks: z.array(z.strictObject({ c: int, r: int, left: nat, gone: z.boolean().optional() })),
    }),
    /** The plaza (src/data/plaza.ts): its sign handed over, or put up with the square round (c,r). */
    plaza: z.strictObject({ step: z.enum(['asked', 'built']), c: int, r: int }),
    day: int.min(1),
    t: z.number().min(0),
    grown: z.array(z.strictObject({ c: int, r: int, young: z.boolean() })),
    glimmer: z.strictObject({ c: int, r: int, left: nat }).nullable(),
    finds: z.array(z.strictObject({ id: z.string(), isl: nat, x: finite, z: finite })),
    lost: z.array(
      z.strictObject({
        id: z.string(),
        n: int.positive().default(1),
        isl: nat,
        x: finite,
        z: finite,
      }),
    ),
    sea: z.array(z.strictObject({ id: z.string(), n: int.positive() })),
  })
  .partial()
  .strict();

export type SaveData = z.output<typeof saveSchema>;

/** Every item id a save names, with where (for the "doesn't fit the data" check). */
function itemRefs(save: SaveData): [string, string][] {
  const out: [string, string][] = [];
  const add = (where: string, list: readonly ({ id: string } | null)[] | undefined): void => {
    list?.forEach((q, i) => {
      if (q) out.push([`${where}.${String(i)}`, q.id]);
    });
  };
  add('bar', save.bar);
  add('kit.gear', save.kit?.gear);
  save.kit?.wear.forEach((id, i) => out.push([`kit.wear.${String(i)}`, id]));
  save.placed?.forEach((p, i) => {
    out.push([`placed.${String(i)}`, p.id]);
    add(`placed.${String(i)}.store`, p.store);
    p.cook?.list.forEach((id, j) => out.push([`placed.${String(i)}.cook.${String(j)}`, id]));
  });
  add('finds', save.finds);
  add('lost', save.lost);
  add('sea', save.sea);
  return out;
}

/** Problems that make a well-shaped save not fit this game's data. Empty when it fits. */
export function saveProblems(save: SaveData, data: GameData): string[] {
  const problems: string[] = [];
  const { items } = data.items;
  for (const [where, id] of itemRefs(save))
    if (!(id in items)) problems.push(`${where}: no item "${id}"`);
  for (const id of Object.keys(save.cast ?? {})) {
    if (!(id in data.castaways.castaways)) problems.push(`cast.${id}: no such castaway`);
  }
  for (const id of Object.keys(save.dex ?? {})) {
    if (!(id in data.creatures.creatures)) problems.push(`dex.${id}: no such creature`);
  }
  if (save.intro && !(save.intro.guide in data.castaways.castaways)) {
    problems.push(`intro.guide: no castaway "${save.intro.guide}"`);
  }
  if (save.look) {
    const a = data.avatar;
    const has: Record<keyof typeof save.look, readonly { id: string }[]> = {
      skin: a.skins,
      hair: a.hairs,
      hairColor: a.hairColors,
      eyes: a.eyes,
      nose: a.noses,
      mouth: a.mouths,
    };
    for (const [k, list] of Object.entries(has)) {
      const v = save.look[k as keyof typeof save.look];
      if (!list.some((o) => o.id === v)) problems.push(`look.${k}: no "${v}"`);
    }
  }
  save.quests?.tasks.forEach((t, i) => {
    if (!data.quests.tasks.some((k) => k.k === t.k))
      problems.push(`quests.tasks.${String(i)}: no task "${t.k}"`);
  });
  return problems;
}

export type ReadSave =
  { kind: 'empty' } | { kind: 'ok'; save: SaveData } | { kind: 'discarded'; problems: string[] };

/** Reads the save text from storage: nothing there, a save that fits, or one discarded (and why). */
export function readSave(text: string | null, data: GameData): ReadSave {
  if (text === null || text === '') return { kind: 'empty' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'discarded', problems: ['not JSON'] };
  }
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      kind: 'discarded',
      problems: parsed.error.issues.slice(0, 10).map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const problems = saveProblems(parsed.data, data);
  return problems.length ? { kind: 'discarded', problems } : { kind: 'ok', save: parsed.data };
}

/** The save as stored text. Two equal games give equal text, so an unchanged game isn't written again. */
export function saveText(save: SaveData): string {
  return JSON.stringify(save);
}
