import { describe, expect, it } from 'vitest';
import {
  EXPLORED_SUBDIVISION,
  exploredMapOf,
  isExplored,
  mapWithRuns,
  newRunsOf,
  resizedMap,
  runsOfMap,
  unionOfMaps,
  type ExploredRun,
} from '../src/explored-map.vo';

describe('exploredMapOf', () => {
  it('a 2 × 3 grid becomes an empty map of 8 × 12 subcells', () => {
    const map = exploredMapOf(2, 3);
    expect([map.width, map.height]).toEqual([8, 12]);
    expect(runsOfMap(map)).toEqual([]);
  });

  it('each cell is split into 4 × 4 subcells', () => {
    expect(EXPLORED_SUBDIVISION).toBe(4);
  });

  it.each([1, 100])('a grid of %s cells is at the edge of the range and passes', (cells) => {
    expect(exploredMapOf(cells, cells).width).toBe(cells * 4);
  });

  it.each([
    [0, 1, 'width 0'],
    [101, 1, 'width 101'],
    [1, 0, 'height 0'],
    [1, 2.5, 'height 2.5'],
  ])('a grid of %s × %s cells is refused citing the %s and the range', (width, height, shown) => {
    expect(() => exploredMapOf(width, height)).toThrow(
      new RangeError(
        `Explored map ${shown} is invalid: expected a whole number from 1 to 100 cells.`,
      ),
    );
  });
});

describe('mapWithRuns', () => {
  it('a run of 3 subcells on an empty 2 × 1 grid explores exactly those 3', () => {
    const map = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 3]]);
    expect([isExplored(map, 0, 0), isExplored(map, 2, 0), isExplored(map, 3, 0)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(runsOfMap(map)).toEqual([[0, 0, 3]]);
  });

  it('applying the same run twice gives the same map as applying it once', () => {
    const once = mapWithRuns(exploredMapOf(2, 2), [[1, 2, 3]]);
    expect(runsOfMap(mapWithRuns(once, [[1, 2, 3]]))).toEqual([[1, 2, 3]]);
  });

  it('a run that adds nothing returns the very same map', () => {
    const once = mapWithRuns(exploredMapOf(2, 2), [[1, 2, 3]]);
    expect(mapWithRuns(once, [[1, 3, 1]])).toBe(once);
  });

  it.each<[string, ExploredRun[]]>([
    [
      'in order',
      [
        [0, 0, 2],
        [0, 2, 2],
      ],
    ],
    [
      'reversed',
      [
        [0, 2, 2],
        [0, 0, 2],
      ],
    ],
  ])('two touching runs %s merge into one run of 4', (_order, runs) => {
    expect(runsOfMap(mapWithRuns(exploredMapOf(2, 1), runs))).toEqual([[0, 0, 4]]);
  });

  it('a run past the right edge is cut to the width (the grid shrank)', () => {
    expect(runsOfMap(mapWithRuns(exploredMapOf(1, 1), [[0, 0, 8]]))).toEqual([[0, 0, 4]]);
  });

  it('a run starting left of the map keeps only the part inside its own row', () => {
    expect(runsOfMap(mapWithRuns(exploredMapOf(1, 1), [[1, -2, 4]]))).toEqual([[1, 0, 2]]);
  });

  it.each([4, -1])('a run on row %s, outside a 1-cell grid, is ignored', (row) => {
    const empty = exploredMapOf(1, 1);
    expect(mapWithRuns(empty, [[row, 0, 2]])).toBe(empty);
  });

  it.each<[ExploredRun, string]>([
    [[0, 0, 0], '[0, 0, 0]'],
    [[0, 1, -2], '[0, 1, -2]'],
    [[0, 0.5, 2], '[0, 0.5, 2]'],
  ])('the run %j is refused citing it', (run, shown) => {
    expect(() => mapWithRuns(exploredMapOf(1, 1), [run])).toThrow(
      new RangeError(
        `Explored run ${shown} is invalid: expected [row, start, length] in whole subcells with a length of at least 1.`,
      ),
    );
  });
});

describe('runsOfMap', () => {
  it('lists runs row by row and by start, split where the map is not explored', () => {
    const map = mapWithRuns(exploredMapOf(2, 1), [
      [2, 5, 2],
      [0, 6, 2],
      [0, 0, 2],
    ]);
    expect(runsOfMap(map)).toEqual([
      [0, 0, 2],
      [0, 6, 2],
      [2, 5, 2],
    ]);
  });

  it('a run that reaches the end of a row does not run into the next row', () => {
    const map = mapWithRuns(exploredMapOf(1, 1), [
      [0, 2, 2],
      [1, 0, 1],
    ]);
    expect(runsOfMap(map)).toEqual([
      [0, 2, 2],
      [1, 0, 1],
    ]);
  });
});

describe('newRunsOf', () => {
  it('returns only the subcells explored now that were not before', () => {
    const before = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 4]]);
    const now = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 6]]);
    expect(newRunsOf(before, now)).toEqual([[0, 4, 2]]);
  });

  it('nothing new explored gives no runs', () => {
    const before = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 6]]);
    const now = mapWithRuns(exploredMapOf(2, 1), [[0, 1, 3]]);
    expect(newRunsOf(before, now)).toEqual([]);
  });

  it('a gap inside what was seen before splits the new part in two runs', () => {
    const before = mapWithRuns(exploredMapOf(2, 1), [[0, 2, 2]]);
    const now = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 6]]);
    expect(newRunsOf(before, now)).toEqual([
      [0, 0, 2],
      [0, 4, 2],
    ]);
  });
});

describe('resizedMap', () => {
  it('shrinking 2 × 2 to 1 × 1 keeps the top-left corner and drops the rest', () => {
    const map = mapWithRuns(exploredMapOf(2, 2), [
      [0, 2, 4],
      [5, 0, 1],
    ]);
    const resized = resizedMap(map, 1, 1);
    expect([resized.width, resized.height]).toEqual([4, 4]);
    expect(runsOfMap(resized)).toEqual([[0, 2, 2]]);
  });

  it('growing 1 × 1 to 2 × 2 keeps what was explored and leaves the new part empty', () => {
    const map = mapWithRuns(exploredMapOf(1, 1), [
      [0, 0, 4],
      [3, 1, 2],
    ]);
    const resized = resizedMap(map, 2, 2);
    expect([resized.width, resized.height]).toEqual([8, 8]);
    expect(runsOfMap(resized)).toEqual([
      [0, 0, 4],
      [3, 1, 2],
    ]);
  });

  it('a new size of 0 cells is refused like an empty map', () => {
    expect(() => resizedMap(exploredMapOf(1, 1), 0, 1)).toThrow('Explored map width 0 is invalid');
  });
});

describe('isExplored', () => {
  it.each([
    [-1, 1],
    [4, 0],
    [0, 4],
    [0, -1],
  ])('the subcell (%s, %s), outside the map, is not explored', (x, y) => {
    const full = mapWithRuns(exploredMapOf(1, 1), [
      [0, 0, 4],
      [1, 0, 4],
      [2, 0, 4],
      [3, 0, 4],
    ]);
    expect(isExplored(full, x, y)).toBe(false);
  });
});

describe('unionOfMaps', () => {
  it('two maps add up to what either of them explored', () => {
    const first = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 2]]);
    const second = mapWithRuns(exploredMapOf(2, 1), [
      [0, 1, 3],
      [2, 6, 2],
    ]);
    expect(runsOfMap(unionOfMaps([first, second], 2, 1))).toEqual([
      [0, 0, 4],
      [2, 6, 2],
    ]);
  });

  it('a map of another size is cut or padded to the size asked', () => {
    const wide = mapWithRuns(exploredMapOf(2, 1), [[0, 0, 8]]);
    expect(runsOfMap(unionOfMaps([wide], 1, 1))).toEqual([[0, 0, 4]]);
  });

  it('no maps give an empty map of the size asked', () => {
    const union = unionOfMaps([], 3, 1);
    expect([union.width, union.height, runsOfMap(union)]).toEqual([12, 4, []]);
  });
});
