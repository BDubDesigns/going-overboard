import { z } from 'zod';
import { logsSchema } from './logs';

const positive = z.number().positive();
/** A colour as a 0xRRGGBB number. */
const colour = z.number().int().min(0).max(0xffffff);

/** The demo's one piece of gameplay: a cube that spins. */
export const cubeSchema = z.object({
  /** Edge length in world units. The view sizes the mesh from this, never the other way round. */
  size: positive,
  /** Spin speed in radians per second. */
  spinRadPerS: z.number(),
  colour,
});

/** How the scene is drawn. Looks only: none of it changes the rules. */
export const sceneSchema = z.object({
  background: colour,
  cameraFovDeg: z.number().min(10).max(120),
  /** Camera distance from the cube's centre. Must leave the whole cube in front of the camera. */
  cameraDistance: positive,
  /** Cap on devicePixelRatio: cheap phones with 3x screens can't fill every pixel. */
  maxPixelRatio: z.number().min(1).max(4),
});

export const timingSchema = z.object({
  /** Longest frame step the rules accept (s): a hitch or a backgrounded tab can't jump the game. */
  maxStepS: positive,
});

export const gameDataShape = z.object({
  cube: cubeSchema,
  scene: sceneSchema,
  timing: timingSchema,
  /** The playtest log and the grown-ups' menu (src/data/logs.ts). */
  logs: logsSchema,
});

/** The data as written in src/data (before validation). */
export type GameDataInput = z.input<typeof gameDataShape>;
/** The validated data the game reads. */
export type GameData = z.output<typeof gameDataShape>;
export type Cube = GameData['cube'];
export type Scene = GameData['scene'];
