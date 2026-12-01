import { isExplored, runsOfMap, type ExploredMap } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { rasterOfView, rasterScanningRows } from '@/lib/explored-raster';
import { sightNowOf, type SightInteraction } from '@/features/board/use-board-sight';
import { NO_SIGHT_OUTLINES } from '@/lib/sight-geometry';
import { CELL_WORLD_SIZE, type Point } from '@/renderer/camera';
import { fogViewOf, type FogView } from '@/renderer/fog-view';
import { northWall } from '../support/wall-fixtures';
import { BIA_AT_TABLE, VHARN_SCENE, lyra, vharnBoard } from '../support/table-session-fixtures';

const CELL = CELL_WORLD_SIZE;
const IDLE: SightInteraction = {
  sightPreview: false,
  selectedTokenIds: [],
  drag: null,
  preview: [],
  facingPreview: {},
};

let fogsMade = 0;

// A 20 × 12 fog with nothing open, each with a sight of its own; each scenario opens what it needs.
function fogOf(overrides: Partial<FogView> = {}): FogView {
  return {
    width: VHARN_SCENE.widthCells * CELL,
    height: VHARN_SCENE.heightCells * CELL,
    dim: [],
    bright: [],
    holes: [],
    lit: { bright: [], dim: [] },
    sightLines: [],
    blockerHoles: { bright: [], dim: [] },
    walls: [],
    explored: null,
    sightKey: `sight ${++fogsMade}`,
    key: `fog ${fogsMade}`,
    ...overrides,
  };
}

// The square of whole cells from (col, row), `cells` wide and tall, in world px.
function squareAt(col: number, row: number, cells = 1): Point[] {
  const [left, top] = [col * CELL, row * CELL];
  const [right, bottom] = [left + cells * CELL, top + cells * CELL];
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

// The map of `fog` and the subcell rows its scan went through, in order.
function scanned(fog: FogView): Readonly<{ runs: ReturnType<typeof runsOfMap>; rows: number[] }> {
  const rows: number[] = [];
  const map = rasterScanningRows(fog, (row) => rows.push(row));
  return { runs: runsOfMap(map), rows };
}

// The rows `first` to `last`, both in.
function rowsFrom(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

// The rectangle between the world px `left`..`right` and `top`..`bottom`.
function rectOf(left: number, top: number, right: number, bottom: number): Point[] {
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

// Whether the middle subcell of the cell (col, row) is explored.
function cellExplored(map: ExploredMap, col: number, row: number): boolean {
  return isExplored(map, col * 4 + 1, row * 4 + 1);
}

describe('rasterOfView', () => {
  it('a square of one cell open at (2, 3) marks its 16 subcells and nothing else', () => {
    const map = rasterOfView(fogOf({ dim: [squareAt(2, 3)] }));

    expect({ width: map.width, height: map.height }).toEqual({ width: 80, height: 48 });
    expect(runsOfMap(map)).toEqual([
      [12, 8, 4],
      [13, 8, 4],
      [14, 8, 4],
      [15, 8, 4],
    ]);
  });

  it('by daylight, the sight cut by a wall at x = 6 marks nothing behind it', () => {
    const wall = northWall({
      x: 6,
      y: 0,
      width: 0,
      height: 12,
      points: [
        [0, 0],
        [0, 12],
      ],
    });
    const board = vharnBoard({
      viewer: { userId: BIA_AT_TABLE.userId, role: 'player' },
      scene: { ...VHARN_SCENE, vision: 'daylight' },
      tokens: [lyra()],
      walls: [wall],
    });
    const sight = sightNowOf({ board, dragged: {} }, IDLE, [], NO_SIGHT_OUTLINES);
    const { scene, walls, lights, tokens } = board;
    const fog = fogViewOf({ sight, scene, walls, lights, tokens, landing: new Map() });

    const map = rasterOfView(fog!);

    expect(cellExplored(map, 5, 4)).toBe(true);
    expect(cellExplored(map, 0, 11)).toBe(true);
    expect(cellExplored(map, 6, 4)).toBe(false);
    expect(cellExplored(map, 12, 0)).toBe(false);
  });

  it('a light out of every line of sight marks nothing; inside one, it marks what it lights', () => {
    const lit = { bright: [], dim: [squareAt(10, 5, 2)] };
    const unseen = rasterOfView(fogOf({ lit, sightLines: [squareAt(0, 0, 5)] }));
    const seen = rasterOfView(fogOf({ lit, sightLines: [squareAt(9, 4, 2)] }));

    expect(runsOfMap(unseen)).toEqual([]);
    expect(cellExplored(seen, 10, 5)).toBe(true);
    expect(cellExplored(seen, 11, 5)).toBe(false);
    expect(cellExplored(seen, 9, 4)).toBe(false);
  });

  it('the hole of an eye marks the cells the token stands on, even with no sight of its own', () => {
    const hole = { x: 4 * CELL, y: 7 * CELL, width: 2 * CELL, height: CELL };

    const map = rasterOfView(fogOf({ holes: [hole] }));

    expect(runsOfMap(map)).toEqual([
      [28, 16, 8],
      [29, 16, 8],
      [30, 16, 8],
      [31, 16, 8],
    ]);
  });

  it('the bright area counts as open as well, joined with the dim one', () => {
    const map = rasterOfView(fogOf({ bright: [squareAt(0, 0)], dim: [squareAt(1, 0)] }));

    expect(runsOfMap(map)).toEqual([0, 1, 2, 3].map((row) => [row, 0, 8]));
  });

  it('the same sight gives back the very same map, a new memory or not; a new sight works it out', () => {
    const fog = fogOf({ dim: [squareAt(2, 3)] });
    const first = rasterOfView(fog);
    const remembered = { ...fog, explored: first, key: `${fog.key} remembered` };

    expect(rasterOfView(fog)).toBe(first);
    expect(rasterOfView(remembered)).toBe(first);
    const moved = rasterOfView({ ...fog, sightKey: 'another sight' });
    expect(moved).not.toBe(first);
    expect(runsOfMap(moved)).toEqual(runsOfMap(first));
  });
});

describe('rasterScanningRows', () => {
  it('a sight in the corner of a 100-cell scene scans its 12 rows of 400 and marks the same map', () => {
    const scene = { width: 100 * CELL, height: 100 * CELL };

    const { runs, rows } = scanned(fogOf({ ...scene, dim: [squareAt(0, 0, 3)] }));

    expect(runs).toEqual(rowsFrom(0, 11).map((row) => [row, 0, 12]));
    expect(rows).toEqual(rowsFrom(0, 11));
  });

  it('a sight past the top and the bottom of the scene scans every row, none lost or out', () => {
    const tall = rectOf(3 * CELL, -CELL, 4 * CELL, 13 * CELL);

    const { runs, rows } = scanned(fogOf({ dim: [tall] }));

    expect(runs).toEqual(rowsFrom(0, 47).map((row) => [row, 12, 4]));
    expect(rows).toEqual(rowsFrom(0, 47));
  });

  it('a top edge right on the center of row 2 counts that row once; the bottom one on row 6 does not', () => {
    const onCenters = rectOf(0, 40, CELL, 104);

    const { runs, rows } = scanned(fogOf({ dim: [onCenters] }));

    expect(runs).toEqual(rowsFrom(2, 5).map((row) => [row, 0, 4]));
    expect(rows).toEqual(rowsFrom(2, 6));
  });

  it('a fog with nothing open gives the empty map without scanning a row', () => {
    const { runs, rows } = scanned(fogOf());

    expect(runs).toEqual([]);
    expect(rows).toEqual([]);
  });

  it('a light seen far below the eyes widens the scan down to it and marks it', () => {
    const lit = { bright: [], dim: [squareAt(10, 8)] };

    const { runs, rows } = scanned(
      fogOf({ dim: [squareAt(0, 0)], lit, sightLines: [squareAt(10, 8)] }),
    );

    expect(runs).toEqual([
      ...rowsFrom(0, 3).map((row) => [row, 0, 4]),
      ...rowsFrom(32, 35).map((row) => [row, 40, 4]),
    ]);
    expect(rows).toEqual(rowsFrom(0, 35));
  });
});
