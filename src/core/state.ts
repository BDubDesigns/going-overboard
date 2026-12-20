import type { GameData } from '../data';
import { Rng } from './rng';

/** The demo's whole game state: plain data, no rendering, so it's easy to test and replay. */
export interface GameState {
  /** The cube's spin angle (radians). */
  angle: number;
  /** Time played (s). */
  elapsedS: number;
}

/** A fresh game. The seed picks the starting angle, so the same seed always starts the same way. */
export function newGame(seed: number | string): GameState {
  const rng = new Rng(seed);
  return { angle: rng.range(0, Math.PI * 2), elapsedS: 0 };
}

/** Advances the rules by one frame. The step is clamped so a long hitch can't jump the game. */
export function step(state: GameState, dtS: number, data: GameData): GameState {
  const dt = Math.min(Math.max(dtS, 0), data.timing.maxStepS);
  return {
    angle: (state.angle + data.cube.spinRadPerS * dt) % (Math.PI * 2),
    elapsedS: state.elapsedS + dt,
  };
}
