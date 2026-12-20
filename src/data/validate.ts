import { gestureProblems } from '@qcfailed/kit/debug-menu/gesture';
import { z } from 'zod';
import { gameDataShape, type GameData } from './schema';

type Path = (string | number)[];

/**
 * Checks across data files that one field's schema can't: references point at things that exist,
 * and numbers that depend on each other agree.
 */
function checkConsistency(data: GameData, ctx: z.RefinementCtx): void {
  const issue = (path: Path, message: string): void => {
    ctx.addIssue({ code: 'custom', path, message });
  };
  // The cube's corners reach sqrt(3)/2 of its edge from the centre; the camera must sit outside.
  const reach = (Math.sqrt(3) / 2) * data.cube.size;
  if (data.scene.cameraDistance <= reach) {
    issue(
      ['scene', 'cameraDistance'],
      `Camera at ${data.scene.cameraDistance} is inside the cube (corners reach ${reach.toFixed(2)})`,
    );
  }
  // The grown-ups' menu: a corner pattern a child won't hit by accident.
  for (const problem of gestureProblems(data.logs.gesture)) issue(['logs', 'gesture'], problem);
}

const gameDataSchema = gameDataShape.superRefine(checkConsistency);

export class GameDataError extends Error {
  override name = 'GameDataError';
}

/** Validates raw game data. Bad data throws with every problem listed, so it fails loudly at startup. */
export function parseGameData(raw: unknown): GameData {
  const result = gameDataSchema.safeParse(raw);
  if (!result.success) {
    throw new GameDataError(`Game data is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
