import { describe, expect, it } from 'vitest';
import { GameDataError, loadGameData, parseGameData, rawGameData } from '../src/data';

describe('game data', () => {
  it('is valid as shipped', () => {
    expect(() => loadGameData()).not.toThrow();
  });

  it('fails loudly on a bad field', () => {
    const bad = { ...rawGameData, cube: { ...rawGameData.cube, size: -1 } };
    expect(() => parseGameData(bad)).toThrow(GameDataError);
    expect(() => parseGameData(bad)).toThrow(/cube\.size/);
  });

  it('fails loudly on a missing area', () => {
    const bad = { cube: rawGameData.cube, scene: rawGameData.scene };
    expect(() => parseGameData(bad)).toThrow(GameDataError);
  });

  it('fails loudly when numbers disagree across files', () => {
    const bad = { ...rawGameData, scene: { ...rawGameData.scene, cameraDistance: 0.5 } };
    expect(() => parseGameData(bad)).toThrow(/inside the cube/);
  });
});
