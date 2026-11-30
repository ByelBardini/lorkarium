import type { ExploredOfUserDto, FogExploredEventDto, SceneDto } from '@lorkarium/contracts';
import {
  EXPLORED_SUBDIVISION,
  exploredMapOf,
  mapWithRuns,
  resizedMap,
  type ExploredMap,
} from '@lorkarium/game-core';

/** What each player of the open grid has seen so far, by user id. Unversioned like a drag: it
 *  sits beside the versioned board and is rebuilt from every snapshot. */
export type ExploredState = ReadonlyMap<string, ExploredMap>;

export const EMPTY_EXPLORED: ExploredState = new Map();

/** The memory the snapshot brings, one map of the scene's size per player.
 *
 *  Example: `exploredOfSnapshot(state.explored, state.scene).get(biaId)` */
export function exploredOfSnapshot(
  explored: readonly ExploredOfUserDto[],
  scene: SceneDto,
): ExploredState {
  if (explored.length === 0) return EMPTY_EXPLORED;
  const empty = emptyMapOf(scene);
  return new Map(explored.map(({ userId, runs }) => [userId, mapWithRuns(empty, runs)]));
}

/** The state with one player's new runs united into their map. An event of another grid, or
 *  runs already explored, keep the very same state (nothing to redraw).
 *
 *  Example: `withExplored(state, fogExploredEvent, board.scene)` */
export function withExplored(
  state: ExploredState,
  event: FogExploredEventDto,
  scene: SceneDto,
): ExploredState {
  if (event.sceneId !== scene.id) return state;
  const before = state.get(event.userId) ?? emptyMapOf(scene);
  const after = mapWithRuns(before, event.runs);
  if (after === before) return state;
  return new Map(state).set(event.userId, after);
}

/** The state without one player's memory, or without anyone's (`null`). Nothing to erase keeps
 *  the very same state.
 *
 *  Example: `withoutExplored(state, null).size // 0` */
export function withoutExplored(state: ExploredState, userId: string | null): ExploredState {
  if (userId === null) return state.size === 0 ? state : EMPTY_EXPLORED;
  if (!state.has(userId)) return state;
  const next = new Map(state);
  next.delete(userId);
  return next;
}

/** The state with every map cut (or grown) to the scene's size; a scene of the same size keeps
 *  the very same state.
 *
 *  Example: `fittedExplored(state, { ...scene, widthCells: 10 })` */
export function fittedExplored(state: ExploredState, scene: SceneDto): ExploredState {
  const width = scene.widthCells * EXPLORED_SUBDIVISION;
  const height = scene.heightCells * EXPLORED_SUBDIVISION;
  const fits = [...state.values()].every((map) => map.width === width && map.height === height);
  if (fits) return state;
  const { widthCells, heightCells } = scene;
  return new Map(
    [...state].map(([userId, map]) => [userId, resizedMap(map, widthCells, heightCells)]),
  );
}

function emptyMapOf(scene: SceneDto): ExploredMap {
  return exploredMapOf(scene.widthCells, scene.heightCells);
}
