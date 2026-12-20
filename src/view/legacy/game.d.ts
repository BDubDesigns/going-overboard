import type { Rules } from '../../core/rules';
import type { GameData } from '../../data';
import type { SaveData } from '../../core/save';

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
}

/** Starts the toy's view (Three.js scene, HUD and loop). It reads the page's markup by id. */
export function startGame(deps: GameDeps): void;
