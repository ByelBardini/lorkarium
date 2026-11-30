import type { ExploredOfUserDto, ExploredRunDto } from '@lorkarium/contracts';
import {
  EXPLORED_SUBDIVISION,
  resizedMap,
  runsOfMap,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';
import type { NewSceneExplorationPo, SceneExplorationPo } from './explorations.po';

/** The size of a grid, in cells. */
export type ExploredGridSize = Readonly<{ widthCells: number; heightCells: number }>;

type SavedMap = Pick<SceneExplorationPo, 'width' | 'height' | 'bits'>;

/** The saved memory as a map of the grid's size now: a row saved before the grid was resized is
 *  cropped (or padded) from the top-left corner.
 *
 *  Example: `exploredMapOfRow(row, { widthCells: 20, heightCells: 12 })` */
export function exploredMapOfRow(row: SavedMap, grid: ExploredGridSize): ExploredMap {
  const saved: ExploredMap = { width: row.width, height: row.height, bits: row.bits };
  const fits =
    row.width === grid.widthCells * EXPLORED_SUBDIVISION &&
    row.height === grid.heightCells * EXPLORED_SUBDIVISION;
  return fits ? saved : resizedMap(saved, grid.widthCells, grid.heightCells);
}

/** The row that saves one player's map of one grid.
 *
 *  Example: `toExplorationPo(sceneId, biaId, map)` */
export function toExplorationPo(
  sceneId: string,
  userId: string,
  map: ExploredMap,
): NewSceneExplorationPo {
  return { sceneId, userId, width: map.width, height: map.height, bits: map.bits };
}

/** One player's memory as the snapshot carries it.
 *
 *  Example: `toExploredOfUserDto(biaId, map) // { userId: biaId, runs: [[0, 0, 4]] }` */
export function toExploredOfUserDto(userId: string, map: ExploredMap): ExploredOfUserDto {
  return { userId, runs: toExploredRunDtos(runsOfMap(map)) };
}

/** The game-core's read-only strips as the wire's tuples. */
export function toExploredRunDtos(runs: readonly ExploredRun[]): ExploredRunDto[] {
  return runs.map(([row, start, length]) => [row, start, length]);
}
