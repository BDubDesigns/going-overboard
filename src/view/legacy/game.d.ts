import type { Rules } from '../../core/rules';
import type { GameData } from '../../data';
import type { SaveData } from '../../core/save';
import type { createCoach } from '../coach';
import type { createItemCard } from '../itemCard';
import type { createLookPicker } from '../lookPicker';

/** Where the game keeps its one save. src/main.ts checks a save on the way in. */
export interface SaveStore {
  /** The save, or null for a brand new island (nothing saved, or a bad save discarded). */
  load(): SaveData | null;
  /** Writes the save text; false if the phone wouldn't take it. */
  write(text: string): boolean;
}

export interface GameDeps {
  L: Rules;
  data: GameData;
  store: SaveStore;
  /** The playtest log: an area.what name and plain values. */
  log: (name: string, values: Record<string, unknown>) => void;
  /** Runs after each drawn frame, with the frame's clock (ms). */
  onFrame: (now: number) => void;
  /** The tutorial pointer and the New item card (src/view), passed in so the toy's view can use them. */
  createCoach: typeof createCoach;
  createItemCard: typeof createItemCard;
  /** The look picker (src/view/lookPicker.ts). */
  createLookPicker: typeof createLookPicker;
}

/** Starts the toy's view (Three.js scene, HUD and loop). It reads the page's markup by id. */
export function startGame(deps: GameDeps): void;
