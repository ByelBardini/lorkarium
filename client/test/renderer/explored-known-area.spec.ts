import { exploredMapOf, mapWithRuns, type Wall } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import type { Point } from '@/renderer/camera';
import { exploredKnownAreaOf } from '@/renderer/explored-known-area';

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
