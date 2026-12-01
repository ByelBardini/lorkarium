import {
  EXPLORED_SUBDIVISION,
  exploredMapOf,
  mapWithRuns,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';

// The dungeon of `stressBoardOf()`: 10 × 10 rooms of 10 cells on a 100 × 100 scene.
const ROOMS_PER_SIDE = 10;
const ROOM_CELLS = 10;
const SCENE_CELLS = ROOMS_PER_SIDE * ROOM_CELLS;
const ROOM_SUBCELLS = ROOM_CELLS * EXPLORED_SUBDIVISION;
// The first eye (token 0) stands in room 0, at the top-left corner.
const FIRST_EYE_ROOM = { col: 0, row: 0 };

type Room = Readonly<{ col: number; row: number }>;

/** What the viewer of `stressBoardOf()` already explored: whole rooms of the dungeon, the nearest
 *  to the first eye's room first, until `fraction` (0 to 1) of the scene is covered (whole rooms,
 *  so 10% and 80% are exact). The same map at every call.
 *
 *  Example: `buildBoardView({ ...input, explored: stressExploredOf(0.8) })` */
export function stressExploredOf(fraction: number): ExploredMap {
  if (!(fraction >= 0 && fraction <= 1)) {
    throw new RangeError(`stressExploredOf: expected a fraction from 0 to 1, got ${fraction}`);
  }
  const count = Math.round(fraction * ROOMS_PER_SIDE * ROOMS_PER_SIDE);
  const runs = roomsByDistance().slice(0, count).flatMap(runsOfRoom);
  return mapWithRuns(exploredMapOf(SCENE_CELLS, SCENE_CELLS), runs);
}

function roomsByDistance(): Room[] {
  const rooms = Array.from({ length: ROOMS_PER_SIDE ** 2 }, (_, index) => ({
    col: index % ROOMS_PER_SIDE,
    row: Math.floor(index / ROOMS_PER_SIDE),
  }));
  const distance = ({ col, row }: Room): number =>
    Math.abs(col - FIRST_EYE_ROOM.col) + Math.abs(row - FIRST_EYE_ROOM.row);
  return rooms.sort((a, b) => distance(a) - distance(b) || a.row - b.row || a.col - b.col);
}

function runsOfRoom({ col, row }: Room): ExploredRun[] {
  const top = row * ROOM_SUBCELLS;
  return Array.from({ length: ROOM_SUBCELLS }, (_, line): ExploredRun => {
    return [top + line, col * ROOM_SUBCELLS, ROOM_SUBCELLS];
  });
}
