import type { GameDataInput } from './schema';

// The example data file: one per area of the game, each checked against its schema at startup.
export const cube = {
  size: 1.2,
  spinRadPerS: 0.9,
  colour: 0xd9a441,
} satisfies GameDataInput['cube'];

export const scene = {
  background: 0x1b1f1a,
  cameraFovDeg: 50,
  cameraDistance: 4,
  maxPixelRatio: 2,
} satisfies GameDataInput['scene'];

export const timing = {
  maxStepS: 0.1,
} satisfies GameDataInput['timing'];
