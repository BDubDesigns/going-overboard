// Single source of truth: every number, item, timing and piece of feel tuning lives in src/data.
// Code reads these; it never repeats them.

import { castaways, gaits, speech } from './castaways';
import { bestiary, creatureIds, creatures } from './creatures';
import {
  catalog,
  cats,
  cook,
  cooks,
  gear,
  items,
  recipes,
  sockets,
  tiers,
  unknownCap,
} from './items';
import { logs } from './logs';
import { palette, rainbow } from './palette';
import { events, goalPay, goals, phone, tasks, unicornDefault } from './quests';
import { saves } from './saves';
import type { GameData, GameDataInput } from './schema';
import { tuning } from './tuning';
import { tutorial } from './tutorial';
import { avatar } from './avatar';
import { wake } from './wake';
import { plaza } from './plaza';
import { parseGameData } from './validate';
import { ground, heights, maps, unicornNames, wild } from './world';

export * from './schema';
export { GameDataError, parseGameData } from './validate';

export const rawGameData: GameDataInput = {
  tuning,
  world: { maps, ground, heights, unicornNames, wild },
  plaza,
  items: { gear, catalog, recipes, cats, tiers, unknownCap, items, sockets, cook, cooks },
  creatures: { creatures, creatureIds, bestiary },
  castaways: { gaits, castaways, speech },
  quests: { phone, tasks, unicornDefault, goals, goalPay, events },
  look: { palette, rainbow },
  saves,
  view: { maxPixelRatio: 2 },
  timing: { maxStepS: 0.1 },
  tutorial,
  wake,
  avatar,
  logs,
};

/** The validated game data. Throws a GameDataError if anything in src/data is wrong. */
export function loadGameData(): GameData {
  return parseGameData(rawGameData);
}
