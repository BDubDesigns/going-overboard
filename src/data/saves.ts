import type { GameDataInput } from './schema';
// The one save: this phone's localStorage, checked against the save's schema when it loads (a save that
// doesn't fit is discarded and logged: no save migrations before launch).

export const saves: GameDataInput['saves'] = {
  /** localStorage key. */
  key: 'going-overboard-save',
  /** Seconds between saves while something changed (and always when the game is hidden or closed). */
  everyS: 4,
};
