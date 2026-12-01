import { exploredMapOf, mapWithRuns, type Wall } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import type { Point } from '@/renderer/camera';
import {
  exploredKnownAreaOf,
  exploredOnlyGrew,
  KnownAreaMemory,
} from '@/renderer/explored-known-area';
import type { FogRect } from '@/renderer/fog-view';

// A 10 × 10 scene (subcells of 16 px). Bia explored the first row of subcells from x = 64 on
// (columns 4 to 7), the side of the room right of a wall.
const RIGHT_OF_THE_WALL = mapWithRuns(exploredMapOf(10, 10), [[0, 4, 4]]);

function verticalWallAt(col: number, cells = 2): Wall {
  return {
    kind: 'wall',
    shape: 'line',
    x: col,
    y: 0,
    width: 0,
    height: cells,
    points: [
      [0, 0],
      [0, cells],
    ],
    doorState: null,
  };
}

function areaOf(polygon: readonly Point[]): number {
  const twice = polygon.reduce((sum, { x, y }, index) => {
    const next = polygon[(index + 1) % polygon.length] ?? { x, y };
    return sum + x * next.y - next.x * y;
  }, 0);
  return Math.abs(twice) / 2;
}

describe('exploredKnownAreaOf', () => {
  it('without walls, the explored runs are whole rectangles and nothing is cut', () => {
    const known = exploredKnownAreaOf(RIGHT_OF_THE_WALL, []);

    expect(known).toEqual({ rects: [{ x: 64, y: 0, width: 64, height: 16 }], pieces: [] });
  });

  it('a wall through an explored subcell (x = 70.4 px) cuts it at the wall: nothing behind the face', () => {
    const known = exploredKnownAreaOf(RIGHT_OF_THE_WALL, [verticalWallAt(1.1)]);

    expect(known.rects).toEqual([{ x: 80, y: 0, width: 48, height: 16 }]);
    expect(known.pieces).toHaveLength(1);
    const [piece = []] = known.pieces;
    expect(Math.min(...piece.map(({ x }) => x))).toBeCloseTo(70.4, 6);
    expect(areaOf(piece)).toBeCloseTo((80 - 70.4) * 16, 3);
  });

  it('the end of a wall that crosses the face from the front stays known: the center sees around it', () => {
    const stub: Wall = {
      ...verticalWallAt(1.1),
      y: 0.1,
      points: [
        [0, 0],
        [0.1, 0],
      ],
    };
    const face = verticalWallAt(1.1);

    const [piece = []] = exploredKnownAreaOf(RIGHT_OF_THE_WALL, [face, stub]).pieces;

    expect(Math.min(...piece.map(({ x }) => x))).toBeCloseTo(70.4, 6);
    expect(Math.max(...piece.map(({ x }) => x))).toBeCloseTo(80, 6);
  });

  it('a wall on the edge of the subcells (x = 64 px) cuts nothing off', () => {
    const known = exploredKnownAreaOf(RIGHT_OF_THE_WALL, [verticalWallAt(1)]);

    const pieceArea = known.pieces.reduce((sum, piece) => sum + areaOf(piece), 0);
    const rectArea = known.rects.reduce((sum, { width, height }) => sum + width * height, 0);
    expect(pieceArea + rectArea).toBeCloseTo(64 * 16, 3);
  });

  it('the subcells the wall crosses that were never explored give no piece', () => {
    const known = exploredKnownAreaOf(RIGHT_OF_THE_WALL, [verticalWallAt(1.1, 8)]);

    expect(known.pieces).toHaveLength(1);
  });

  it('a wall right through the center leaves the subcell whole (the center sits on both faces)', () => {
    const [piece = []] = exploredKnownAreaOf(RIGHT_OF_THE_WALL, [verticalWallAt(1.125)]).pieces;

    expect(areaOf(piece)).toBeCloseTo(16 * 16, 3);
  });
});

// Two walls two cells high: one through subcell 4 (x = 70.4 px), one through subcell 9 (147.2 px).
const TWO_WALLS = [verticalWallAt(1.1), verticalWallAt(2.3)];
// Bia walked on: the rest of row 0 (subcells 8 to 11) and row 1 below what she knew (4 to 7).
const WALKED_ON = mapWithRuns(RIGHT_OF_THE_WALL, [
  [0, 8, 4],
  [1, 4, 4],
]);

function knownAreaSize({ rects, pieces }: Readonly<{ rects: FogRect[]; pieces: Point[][] }>) {
  const rectArea = rects.reduce((sum, { width, height }) => sum + width * height, 0);
  return rectArea + pieces.reduce((sum, piece) => sum + areaOf(piece), 0);
}

function cornersOf(pieces: readonly Point[][]): string[] {
  const cornerOf = (piece: readonly Point[]) =>
    `${Math.min(...piece.map(({ x }) => x)).toFixed(1)},${Math.min(...piece.map(({ y }) => y)).toFixed(1)}`;
  return pieces.map(cornerOf).sort();
}

describe('KnownAreaMemory', () => {
  it('the first map is worked out whole and says so with added null', () => {
    const step = new KnownAreaMemory().of(RIGHT_OF_THE_WALL, TWO_WALLS);

    expect(step.rects).toEqual([{ x: 80, y: 0, width: 48, height: 16 }]);
    expect(cornersOf(step.pieces)).toEqual(['70.4,0.0']);
    expect(step.added).toBeNull();
  });

  it('a map that grew gives the known area of the whole map (2816 px²)', () => {
    const memory = new KnownAreaMemory();
    memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);

    const step = memory.of(WALKED_ON, TWO_WALLS);

    expect(knownAreaSize(step)).toBeCloseTo(2816, 3);
    expect(knownAreaSize(step)).toBeCloseTo(
      knownAreaSize(exploredKnownAreaOf(WALKED_ON, TWO_WALLS)),
      3,
    );
    expect(cornersOf(step.pieces)).toEqual(['147.2,0.0', '70.4,0.0', '70.4,16.0']);
  });

  it('a map that grew adds only what the new strips bring', () => {
    const memory = new KnownAreaMemory();
    memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);

    const { added } = memory.of(WALKED_ON, TWO_WALLS);

    expect(added?.rects).toEqual([
      { x: 128, y: 0, width: 16, height: 16 },
      { x: 160, y: 0, width: 32, height: 16 },
      { x: 80, y: 16, width: 48, height: 16 },
    ]);
    expect(cornersOf(added?.pieces ?? [])).toEqual(['147.2,0.0', '70.4,16.0']);
  });

  it('the same map and walls again give the same instance', () => {
    const memory = new KnownAreaMemory();
    const first = memory.of(WALKED_ON, TWO_WALLS);

    expect(memory.of(WALKED_ON, TWO_WALLS)).toBe(first);
  });

  it('a new map with nothing new adds nothing and keeps the area', () => {
    const memory = new KnownAreaMemory();
    memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);
    const copy = { ...RIGHT_OF_THE_WALL, bits: RIGHT_OF_THE_WALL.bits.slice() };

    const step = memory.of(copy, TWO_WALLS);

    expect(step.added).toEqual({ rects: [], pieces: [] });
    expect(step.rects).toEqual([{ x: 80, y: 0, width: 48, height: 16 }]);
  });

  it('a crossed subcell of the new strip next to a known one gives its piece once', () => {
    const memory = new KnownAreaMemory();
    const tall = [verticalWallAt(1.1, 8)];
    memory.of(RIGHT_OF_THE_WALL, tall);

    const step = memory.of(mapWithRuns(RIGHT_OF_THE_WALL, [[1, 4, 4]]), tall);

    expect(cornersOf(step.pieces)).toEqual(['70.4,0.0', '70.4,16.0']);
    expect(knownAreaSize(step)).toBeCloseTo(1843.2, 3);
  });

  it('a wall on the left edge of the new strip (x = 64 px) still cuts it, as on the whole map', () => {
    const memory = new KnownAreaMemory();
    const onTheEdge = [verticalWallAt(1)];
    memory.of(mapWithRuns(exploredMapOf(10, 10), [[0, 5, 3]]), onTheEdge);

    const step = memory.of(RIGHT_OF_THE_WALL, onTheEdge);

    expect(step.added?.pieces).toHaveLength(1);
    expect(knownAreaSize(step)).toBeCloseTo(64 * 16, 3);
  });

  it('a map that lost subcells (the GM wiped the seen) is worked out whole, added null', () => {
    const memory = new KnownAreaMemory();
    memory.of(WALKED_ON, TWO_WALLS);

    const step = memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);

    expect(step.added).toBeNull();
    expect(step.rects).toEqual([{ x: 80, y: 0, width: 48, height: 16 }]);
    expect(cornersOf(step.pieces)).toEqual(['70.4,0.0']);
  });

  it('new walls (another array) are worked out whole, added null', () => {
    const memory = new KnownAreaMemory();
    memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);

    const step = memory.of(WALKED_ON, [...TWO_WALLS]);

    expect(step.added).toBeNull();
    expect(knownAreaSize(step)).toBeCloseTo(2816, 3);
  });

  it('a map of another size is worked out whole, added null', () => {
    const memory = new KnownAreaMemory();
    memory.of(RIGHT_OF_THE_WALL, TWO_WALLS);
    const wider = mapWithRuns(exploredMapOf(12, 10), [
      [0, 4, 8],
      [1, 4, 4],
    ]);

    const step = memory.of(wider, TWO_WALLS);

    expect(step.added).toBeNull();
    expect(knownAreaSize(step)).toBeCloseTo(2816, 3);
  });

  it('no map knows nothing, added null', () => {
    const memory = new KnownAreaMemory();
    memory.of(WALKED_ON, TWO_WALLS);

    expect(memory.of(null, TWO_WALLS)).toEqual({ rects: [], pieces: [], added: null });
  });
});

describe('exploredOnlyGrew', () => {
  const GREW = mapWithRuns(RIGHT_OF_THE_WALL, [[1, 4, 4]]);

  it.each([
    ['a map with a new strip', true, RIGHT_OF_THE_WALL, GREW],
    ['the same map', true, RIGHT_OF_THE_WALL, RIGHT_OF_THE_WALL],
    ['a map that lost a strip (the master erased)', false, GREW, RIGHT_OF_THE_WALL],
    ['a map of another size', false, RIGHT_OF_THE_WALL, exploredMapOf(12, 10)],
  ])('%s: only grew is %s', (_case, grew, before, now) => {
    expect(exploredOnlyGrew(before, now)).toBe(grew);
  });
});
