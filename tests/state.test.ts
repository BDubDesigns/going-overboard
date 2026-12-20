import { describe, expect, it } from 'vitest';
import { newGame, step } from '../src/core/state';
import { loadGameData } from '../src/data';

const data = loadGameData();

describe('game state', () => {
  it('starts the same way from the same seed', () => {
    expect(newGame('x')).toEqual(newGame('x'));
  });

  it('clamps a long frame to the data step', () => {
    const after = step(newGame('x'), 5, data);
    expect(after.elapsedS).toBe(data.timing.maxStepS);
  });
});
