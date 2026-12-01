import {
  EXPLORED_SUBDIVISION,
  isExplored,
  mapWithRuns,
  newRunsOf,
  runsOfMap,
  wallSegments,
  type ExploredMap,
  type ExploredRun,
  type Wall,
} from '@lorkarium/game-core';
import { CELL_WORLD_SIZE, type Point } from './camera';
import type { FogRect } from './fog-view';

const SUBCELL_WORLD = CELL_WORLD_SIZE / EXPLORED_SUBDIVISION;
// Rays skim past each corner by this much (radians), to see what lies just beyond it.
const SKIM = 1e-4;

type WorldSegment = Readonly<{ from: Point; to: Point }>;

/** The explored memory as the area a player knows, in world px: whole `rects` for the subcells no
 *  wall crosses, and for each one a wall crosses, the `pieces` of it seen from its center. A
 *  subcell is explored when its center was seen, so the square stops at the walls in it: the back
 *  face of a wall, and the end of another wall crossing it, stay out.
 *
 *  Example: `exploredKnownAreaOf(fog.explored, fog.walls).pieces.length` */
export function exploredKnownAreaOf(
  map: ExploredMap,
  walls: readonly Wall[],
): Readonly<{ rects: FogRect[]; pieces: Point[][] }> {
  return knownAreaOfRuns(map, runsOfMap(map), walls.flatMap(wallSegments).map(inWorld));
}

type KnownArea = Readonly<{ rects: FogRect[]; pieces: Point[][] }>;
/** The known area of the whole map, plus what this step `added` to the last one; `added: null`
 *  means the area was worked out again from nothing (first map, a map that lost subcells or
 *  changed size, other walls), so whatever was drawn from the old one has to be redrawn. */
export type KnownAreaStep = KnownArea & Readonly<{ added: KnownArea | null }>;

const NO_KNOWN_AREA: KnownAreaStep = { rects: [], pieces: [], added: null };

/** The known area kept across steps: a map that only grew is cut at the walls over its new strips
 *  alone, so a step costs what was walked, not what was ever explored. The same map and walls
 *  give the same instance back.
 *
 *  Example: `memory.of(fog.explored, fog.walls).added?.rects` → the rectangles of the new strips */
export class KnownAreaMemory {
  private read: Readonly<{ map: ExploredMap | null; walls: readonly Wall[] }> | null = null;
  private step = NO_KNOWN_AREA;

  of(map: ExploredMap | null, walls: readonly Wall[]): KnownAreaStep {
    if (this.read?.map === map && this.read.walls === walls) return this.step;
    const before = this.read;
    this.read = { map, walls };
    this.step = map ? this.stepTo(before, map, walls) : NO_KNOWN_AREA;
    return this.step;
  }

  private stepTo(
    before: Readonly<{ map: ExploredMap | null; walls: readonly Wall[] }> | null,
    map: ExploredMap,
    walls: readonly Wall[],
  ): KnownAreaStep {
    const grown = before?.walls === walls && before.map && exploredOnlyGrew(before.map, map);
    if (!grown) return { ...exploredKnownAreaOf(map, walls), added: null };
    const added = knownAreaOfNewRuns(map, newRunsOf(before.map, map), walls);
    const { rects, pieces } = this.step;
    return { rects: [...rects, ...added.rects], pieces: [...pieces, ...added.pieces], added };
  }
}

/** Whether `now` only added subcells to `before` (same size, none lost).
 *
 *  Example: `exploredOnlyGrew(saw, mapWithRuns(saw, [[0, 0, 4]]))` → `true` */
export function exploredOnlyGrew(before: ExploredMap, now: ExploredMap): boolean {
  if (before.width !== now.width || before.height !== now.height) return false;
  return newRunsOf(now, before).length === 0;
}

// The known area of the new strips alone: only their subcells count as explored, and only the
// walls whose box meets theirs can cross one.
function knownAreaOfNewRuns(
  map: ExploredMap,
  runs: readonly ExploredRun[],
  walls: readonly Wall[],
): KnownArea {
  if (runs.length === 0) return { rects: [], pieces: [] };
  const fresh = mapWithRuns({ ...map, bits: new Uint8Array(map.bits.length) }, runs);
  const box = boxOfRuns(runs);
  const near = walls
    .flatMap(wallSegments)
    .map(inWorld)
    .filter((segment) => meets(box, segment));
  return knownAreaOfRuns(fresh, runs, near);
}

function knownAreaOfRuns(
  map: ExploredMap,
  runs: readonly ExploredRun[],
  segments: readonly WorldSegment[],
): KnownArea {
  const crossed = crossedSubcellsOf(map, segments);
  const rects = runs.flatMap((run) => rectsAround(run, map.width, crossed));
  const pieces = [...crossed].map(([index, inside]) => {
    const corner = { x: (index % map.width) * SUBCELL_WORLD, y: rowOf(index, map) * SUBCELL_WORLD };
    return visiblePieceOf(corner, inside);
  });
  return { rects, pieces };
}

type WorldBox = Readonly<{ left: number; top: number; right: number; bottom: number }>;

function boxOfRuns(runs: readonly ExploredRun[]): WorldBox {
  const lefts = runs.map(([, start]) => start);
  const rights = runs.map(([, start, length]) => start + length);
  const rows = runs.map(([row]) => row);
  return {
    left: Math.min(...lefts) * SUBCELL_WORLD,
    top: Math.min(...rows) * SUBCELL_WORLD,
    right: Math.max(...rights) * SUBCELL_WORLD,
    bottom: (Math.max(...rows) + 1) * SUBCELL_WORLD,
  };
}

// Closed on every side: a wall on the edge of a subcell is walked into it (see `axisWalk`).
function meets(box: WorldBox, { from, to }: WorldSegment): boolean {
  if (Math.max(from.x, to.x) < box.left || Math.min(from.x, to.x) > box.right) return false;
  return Math.max(from.y, to.y) >= box.top && Math.min(from.y, to.y) <= box.bottom;
}

function rowOf(index: number, map: ExploredMap): number {
  return Math.floor(index / map.width);
}

// Explored subcells (by `row * width + col`) that some wall segment goes through, with those.
function crossedSubcellsOf(
  map: ExploredMap,
  segments: readonly WorldSegment[],
): Map<number, WorldSegment[]> {
  const crossed = new Map<number, WorldSegment[]>();
  for (const segment of segments) {
    const explored = subcellsAlong(segment).filter(([col, row]) => isExplored(map, col, row));
    for (const [col, row] of explored) {
      const index = row * map.width + col;
      crossed.set(index, [...(crossed.get(index) ?? []), segment]);
    }
  }
  return crossed;
}

function inWorld({ from, to }: Readonly<{ from: Point; to: Point }>): WorldSegment {
  const scale = ({ x, y }: Point) => ({ x: x * CELL_WORLD_SIZE, y: y * CELL_WORLD_SIZE });
  return { from: scale(from), to: scale(to) };
}

// Every subcell the segment passes through (a grid walk, Amanatides & Woo).
function subcellsAlong({ from, to }: WorldSegment): [col: number, row: number][] {
  const x = axisWalk(from.x, to.x);
  const y = axisWalk(from.y, to.y);
  const cells: [number, number][] = [];
  for (;;) {
    cells.push([x.cell, y.cell]);
    if (x.next > 1 && y.next > 1) return cells;
    const along = x.next < y.next ? x : y;
    along.cell += along.step;
    along.next += along.delta;
  }
}

// The walk along one axis: the subcell, its step, and the fraction of the segment at which the
// walk next crosses a subcell edge (`next`), then every `delta` after.
function axisWalk(
  start: number,
  end: number,
): { cell: number; step: number; next: number; delta: number } {
  const cell = Math.floor(start / SUBCELL_WORLD);
  const span = end - start;
  if (span === 0) return { cell, step: 0, next: Infinity, delta: Infinity };
  const edge = span > 0 ? (cell + 1) * SUBCELL_WORLD : cell * SUBCELL_WORLD;
  const step = span > 0 ? 1 : -1;
  return { cell, step, next: (edge - start) / span, delta: SUBCELL_WORLD / Math.abs(span) };
}

// A run as rectangles, broken where a wall crosses one of its subcells.
function rectsAround(
  [row, start, length]: ExploredRun,
  width: number,
  crossed: ReadonlyMap<number, unknown>,
): FogRect[] {
  const rects: FogRect[] = [];
  let from = start;
  for (let col = start; col <= start + length; col += 1) {
    const ends = col === start + length || crossed.has(row * width + col);
    if (!ends) continue;
    if (col > from) rects.push(rectOf(row, from, col - from));
    from = col + 1;
  }
  return rects;
}

function rectOf(row: number, start: number, length: number): FogRect {
  const y = row * SUBCELL_WORLD;
  return { x: start * SUBCELL_WORLD, y, width: length * SUBCELL_WORLD, height: SUBCELL_WORLD };
}

// The part of the subcell its center sees past the walls in it: a ray toward each corner (and
// just to either side), stopped at the nearest wall or edge.
function visiblePieceOf(corner: Point, walls: readonly WorldSegment[]): Point[] {
  const center = { x: corner.x + SUBCELL_WORLD / 2, y: corner.y + SUBCELL_WORLD / 2 };
  const inside = walls.flatMap((wall) => clippedTo(corner, wall) ?? []);
  const segments = [...edgesOf(corner), ...inside];
  const angles = segments
    .flatMap(({ from, to }) => [from, to])
    .map(({ x, y }) => Math.atan2(y - center.y, x - center.x))
    .flatMap((angle) => [angle - SKIM, angle, angle + SKIM])
    .sort((a, b) => a - b);
  return angles.flatMap((angle) => nearestHit(center, angle, segments) ?? []);
}

function edgesOf({ x, y }: Point): WorldSegment[] {
  const far = { x: x + SUBCELL_WORLD, y: y + SUBCELL_WORLD };
  const corners = [{ x, y }, { x: far.x, y }, far, { x, y: far.y }];
  return corners.map((from, index) => ({ from, to: corners[(index + 1) % 4] ?? from }));
}

// The part of the wall inside the subcell (Liang & Barsky): its ends are corners of the piece.
function clippedTo(corner: Point, { from, to }: WorldSegment): WorldSegment | null {
  const span = { x: to.x - from.x, y: to.y - from.y };
  let [enter, exit] = [0, 1];
  for (const [pull, room] of [
    [-span.x, from.x - corner.x],
    [span.x, corner.x + SUBCELL_WORLD - from.x],
    [-span.y, from.y - corner.y],
    [span.y, corner.y + SUBCELL_WORLD - from.y],
  ] as const) {
    if (pull === 0 && room < 0) return null;
    if (pull < 0) enter = Math.max(enter, room / pull);
    if (pull > 0) exit = Math.min(exit, room / pull);
  }
  if (enter > exit) return null;
  const at = (t: number) => ({ x: from.x + span.x * t, y: from.y + span.y * t });
  return { from: at(enter), to: at(exit) };
}

function nearestHit(origin: Point, angle: number, segments: readonly WorldSegment[]): Point | null {
  const ray = { x: Math.cos(angle), y: Math.sin(angle) };
  const reach = Math.min(...segments.map((segment) => rayReach(origin, ray, segment)));
  if (!Number.isFinite(reach)) return null;
  return { x: origin.x + ray.x * reach, y: origin.y + ray.y * reach };
}

// How far along the ray it meets the segment (Infinity: never). A wall through the center itself
// does not stop it: the center sits on both faces.
function rayReach(origin: Point, ray: Point, { from, to }: WorldSegment): number {
  const side = { x: to.x - from.x, y: to.y - from.y };
  const cross = ray.x * side.y - ray.y * side.x;
  if (Math.abs(cross) < 1e-12) return Infinity;
  const gap = { x: from.x - origin.x, y: from.y - origin.y };
  const reach = (gap.x * side.y - gap.y * side.x) / cross;
  const along = (gap.x * ray.y - gap.y * ray.x) / cross;
  if (reach <= 1e-9 || along < 0 || along > 1) return Infinity;
  return reach;
}
