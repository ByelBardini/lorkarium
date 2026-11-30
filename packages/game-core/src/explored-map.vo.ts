/** Subcells per cell side: the memory is kept in quarter cells, fine enough for the fade to read
 *  as the edge of sight and coarse enough that a 100 × 100 grid fits in 20 KB. */
export const EXPLORED_SUBDIVISION = 4;
export const EXPLORED_CELLS_MAX = 100;

/** What one viewer has already seen on a grid: one bit per subcell, row by row from the top-left
 *  corner (bit `y * width + x`, low bit first). `width` and `height` are in subcells. Never
 *  mutated: every operation returns a new map. */
export interface ExploredMap {
  readonly width: number;
  readonly height: number;
  readonly bits: Uint8Array;
}

/** A horizontal strip of explored subcells: the form the map takes on the wire. */
export type ExploredRun = readonly [row: number, start: number, length: number];

/** An empty map for a grid measured in cells, from 1 to 100 on each side.
 *
 *  Example: `exploredMapOf(2, 3)` → a map of 8 × 12 subcells; `exploredMapOf(0, 1)` throws a
 *  `RangeError` citing the width 0 */
export function exploredMapOf(widthCells: number, heightCells: number): ExploredMap {
  const width = subcellsOf('width', widthCells);
  const height = subcellsOf('height', heightCells);
  return { width, height, bits: new Uint8Array(Math.ceil((width * height) / 8)) };
}

/** Every explored strip of the map, ordered by row and start, none empty and no two touching.
 *
 *  Example: a 2 × 1 grid with subcells 0 to 2 of the first row explored → `[[0, 0, 3]]` */
export function runsOfMap(map: ExploredMap): ExploredRun[] {
  return runsWhere(map, (x, y) => isExplored(map, x, y));
}

/** The map with the strips added. Idempotent and order-free; the part of a strip outside the map
 *  is cut, never refused (the grid may have shrunk since it was sent). Nothing new → the same map.
 *
 *  Example: `mapWithRuns(exploredMapOf(1, 1), [[0, 0, 8]])` → row 0 explored from 0 to 3 */
export function mapWithRuns(map: ExploredMap, runs: readonly ExploredRun[]): ExploredMap {
  const bits = map.bits.slice();
  let changed = false;
  for (const run of runs) {
    changed = setRun(map, bits, checkedRun(run)) || changed;
  }
  return changed ? { width: map.width, height: map.height, bits } : map;
}

/** The strips explored in `now` that `before` does not have: what the client sends.
 *
 *  Example: `before` with row 0 from 0 to 3 and `now` from 0 to 5 → `[[0, 4, 2]]` */
export function newRunsOf(before: ExploredMap, now: ExploredMap): ExploredRun[] {
  return runsWhere(now, (x, y) => isExplored(now, x, y) && !isExplored(before, x, y));
}

/** The map for a grid of a new size, in cells: the subcells from the top-left corner stay, the
 *  rest is cut or left empty.
 *
 *  Example: a 2 × 2 map resized to 1 × 1 keeps only its first 4 × 4 subcells */
export function resizedMap(map: ExploredMap, widthCells: number, heightCells: number): ExploredMap {
  return mapWithRuns(exploredMapOf(widthCells, heightCells), runsOfMap(map));
}

/** Whether the subcell (x, y) was explored; outside the map → `false`.
 *
 *  Example: `isExplored(exploredMapOf(1, 1), 4, 0)` → `false` */
export function isExplored(map: ExploredMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
  const index = y * map.width + x;
  return ((map.bits[index >> 3] ?? 0) & (1 << (index & 7))) !== 0;
}

/** What any of the maps explored, on a grid of the size given in cells (the GM's preview and the
 *  spectator see the sum of several players).
 *
 *  Example: `unionOfMaps([first, second], 2, 1)` → every subcell explored in either */
export function unionOfMaps(
  maps: readonly ExploredMap[],
  widthCells: number,
  heightCells: number,
): ExploredMap {
  return mapWithRuns(exploredMapOf(widthCells, heightCells), maps.flatMap(runsOfMap));
}

function subcellsOf(side: 'width' | 'height', cells: number): number {
  if (Number.isInteger(cells) && cells >= 1 && cells <= EXPLORED_CELLS_MAX) {
    return cells * EXPLORED_SUBDIVISION;
  }
  throw new RangeError(
    `Explored map ${side} ${String(cells)} is invalid: expected a whole number from 1 to ${EXPLORED_CELLS_MAX} cells.`,
  );
}

function checkedRun(run: ExploredRun): ExploredRun {
  const [row, start, length] = run;
  if (Number.isInteger(row) && Number.isInteger(start) && Number.isInteger(length) && length >= 1) {
    return run;
  }
  throw new RangeError(
    `Explored run [${run.join(', ')}] is invalid: expected [row, start, length] in whole subcells with a length of at least 1.`,
  );
}

function setRun(map: ExploredMap, bits: Uint8Array, [row, start, length]: ExploredRun): boolean {
  if (row < 0 || row >= map.height) return false;
  const from = row * map.width + Math.max(0, start);
  const to = row * map.width + Math.min(map.width, start + length);
  let changed = false;
  for (let index = from; index < to; index++) {
    const mask = 1 << (index & 7);
    changed = changed || ((bits[index >> 3] ?? 0) & mask) === 0;
    bits[index >> 3] = (bits[index >> 3] ?? 0) | mask;
  }
  return changed;
}

function runsWhere(map: ExploredMap, wanted: (x: number, y: number) => boolean): ExploredRun[] {
  const runs: ExploredRun[] = [];
  for (let y = 0; y < map.height; y++) {
    runs.push(...rowRunsWhere(map.width, y, wanted));
  }
  return runs;
}

function rowRunsWhere(
  width: number,
  y: number,
  wanted: (x: number, y: number) => boolean,
): ExploredRun[] {
  const runs: ExploredRun[] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    const inside = x < width && wanted(x, y);
    if (inside && start < 0) start = x;
    if (!inside && start >= 0) runs.push([y, start, x - start]);
    if (!inside) start = -1;
  }
  return runs;
}
