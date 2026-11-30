import {
  EXPLORED_SUBDIVISION,
  exploredMapOf,
  mapWithRuns,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';
import { CELL_WORLD_SIZE, type Point } from '@/renderer/camera';
import type { FogRect, FogView } from '@/renderer/fog-view';

/** A row's covered subcells: `[from, to)`, sorted, none touching. */
type Spans = readonly (readonly [from: number, to: number])[];
type Edge = Readonly<{ from: Point; to: Point }>;
/** A polygon ready for the scanline: its edges and the rows of world px it spans. */
type Outline = Readonly<{ top: number; bottom: number; edges: readonly Edge[] }>;
type Outlines = readonly Outline[];
type FogOutlines = Readonly<{ seen: Outlines; lit: Outlines; sightLines: Outlines }>;

const SUBCELL = CELL_WORLD_SIZE / EXPLORED_SUBDIVISION;

// The canvas asks again at every render, and the memory changing alone hands a new `FogView` with
// the same areas: the sight's key (`sightKey`, the size of the scene inside it) is what counts.
let lastRaster: Readonly<{ sightKey: string; map: ExploredMap }> | null = null;

/** The subcells this fog opens now: a subcell counts when its center falls in what the eyes see
 *  (bright ∪ dim), in what the lights light inside some line of sight (lit ∩ sightLines), or on
 *  the cells the viewer's tokens stand on (`holes`). The polygons are filled row by row
 *  (scanline), never point by point. The same sight (`sightKey`) gives back the very same map.
 *
 *  Example: `newRunsOf(explored, rasterOfView(view.fog))` */
export function rasterOfView(fog: FogView): ExploredMap {
  if (lastRaster?.sightKey === fog.sightKey) return lastRaster.map;
  const map = rasterOf(fog);
  lastRaster = { sightKey: fog.sightKey, map };
  return map;
}

function rasterOf(fog: FogView): ExploredMap {
  const empty = exploredMapOf(fog.width / CELL_WORLD_SIZE, fog.height / CELL_WORLD_SIZE);
  const outlines = fogOutlinesOf(fog);
  const runs: ExploredRun[] = [];
  for (let row = 0; row < empty.height; row++) {
    const y = (row + 0.5) * SUBCELL;
    for (const [from, to] of openSpansAt(outlines, y, empty.width))
      runs.push([row, from, to - from]);
  }
  return mapWithRuns(empty, runs);
}

function fogOutlinesOf(fog: FogView): FogOutlines {
  const lit = outlinesOf(fog.lit.dim);
  return {
    seen: outlinesOf([...fog.dim, ...fog.bright, ...fog.holes.map(cornersOf)]),
    lit,
    sightLines: outlinesOf(lit.length > 0 ? fog.sightLines : []),
  };
}

// Seen ∪ (lit ∩ line of sight), on the row at `y`.
function openSpansAt({ seen, lit, sightLines }: FogOutlines, y: number, width: number): Spans {
  const litSeen = intersectionOf(spansAt(lit, y, width), spansAt(sightLines, y, width));
  return [...spansAt(seen, y, width), ...litSeen];
}

function outlinesOf(polygons: readonly (readonly Point[])[]): Outlines {
  return polygons.filter(({ length }) => length >= 3).map(outlineOf);
}

function outlineOf(polygon: readonly Point[]): Outline {
  const ys = polygon.map(({ y }) => y);
  const edges = polygon.map((from, index) => ({
    from,
    to: polygon[(index + 1) % polygon.length]!,
  }));
  return { top: Math.min(...ys), bottom: Math.max(...ys), edges };
}

function cornersOf({ x, y, width, height }: FogRect): Point[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

// The subcells of the row at `y` whose centers fall inside any of the outlines (even-odd within
// each polygon), joined.
function spansAt(outlines: Outlines, y: number, width: number): Spans {
  const spans: [number, number][] = [];
  for (const outline of outlines) {
    if (y < outline.top || y > outline.bottom) continue;
    const xs = crossingsOf(outline.edges, y);
    for (let index = 0; index + 1 < xs.length; index += 2) {
      const from = Math.max(0, centerIndexAt(xs[index]!));
      const to = Math.min(width, centerIndexAt(xs[index + 1]!));
      if (to > from) spans.push([from, to]);
    }
  }
  return joined(spans);
}

// Where the edges cross the line `y`, left to right; an edge counts its lower end, not its upper
// one, so a vertex on the line is crossed once and a horizontal edge never.
function crossingsOf(edges: readonly Edge[], y: number): number[] {
  const xs: number[] = [];
  for (const { from, to } of edges) {
    if (from.y <= y === to.y <= y) continue;
    xs.push(from.x + ((y - from.y) * (to.x - from.x)) / (to.y - from.y));
  }
  return xs.sort((left, right) => left - right);
}

// The first subcell whose center is at or past `x`.
function centerIndexAt(x: number): number {
  return Math.ceil(x / SUBCELL - 0.5);
}

function joined(spans: [number, number][]): Spans {
  spans.sort((left, right) => left[0] - right[0]);
  const out: [number, number][] = [];
  for (const span of spans) {
    const last = out[out.length - 1];
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else out.push([span[0], span[1]]);
  }
  return out;
}

function intersectionOf(left: Spans, right: Spans): Spans {
  const out: [number, number][] = [];
  let [i, j] = [0, 0];
  while (i < left.length && j < right.length) {
    const [a, b] = [left[i]!, right[j]!];
    const [from, to] = [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
    if (to > from) out.push([from, to]);
    if (a[1] < b[1]) i++;
    else j++;
  }
  return out;
}
