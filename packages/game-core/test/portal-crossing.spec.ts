import { describe, expect, it } from 'vitest';
import { cell } from '../src/cell.vo';
import { enteredPortal, portalArrival, touchedPortal } from '../src/portal-crossing';
import { portalArea } from '../src/portal.vo';
import type { TokenBox } from '../src/token-resize';
import { tokenSize } from '../src/token-size.vo';
import { wall, type DoorState, type Wall } from '../src/wall.vo';

const SCENE_20_BY_12 = { widthCells: 20, heightCells: 12 };
const ONE = tokenSize(1, 1);

function box(col: number, row: number, width = 1, height = 1): TokenBox {
  return { col, row, width, height };
}

function area(col: number, row: number, width = 1, height = 1): TokenBox {
  return portalArea({ col, row, width, height });
}

const STAIRS = { id: 'stairs', a: area(3, 3, 2, 1), b: area(12, 8, 2, 1) };

describe('touchedPortal', () => {
  it.each([3, 4])('a 1×1 token on column %s of a 2×1 end touches it', (col) => {
    expect(touchedPortal(box(col, 3), [STAIRS])).toEqual({ portalId: 'stairs', side: 'a' });
  });

  it('a token on the other end touches side b', () => {
    expect(touchedPortal(box(13, 8), [STAIRS])).toEqual({ portalId: 'stairs', side: 'b' });
  });

  it.each([
    [2, 3],
    [5, 3],
    [3, 2],
    [3, 4],
  ])('a token on the neighbour cell (%s, %s), edge to edge, touches nothing', (col, row) => {
    expect(touchedPortal(box(col, row), [STAIRS])).toBeNull();
  });

  it('a half-cell token inside the end touches it', () => {
    const rat = box(4.5, 3.5, 0.5, 0.5);
    expect(touchedPortal(rat, [STAIRS])).toEqual({ portalId: 'stairs', side: 'a' });
  });

  it.each([
    ['wider', area(4, 4, 2, 1)],
    ['taller', area(4, 4, 1, 2)],
  ])('a 3×3 token over two portals takes the newer one when its overlap is %s', (_axis, end) => {
    const older = { id: 'older', a: area(3, 3), b: area(15, 0) };
    const newer = { id: 'newer', a: area(18, 0), b: end };
    const ogre = box(3, 3, 3, 3);
    expect(touchedPortal(ogre, [older, newer])).toEqual({ portalId: 'newer', side: 'b' });
  });

  it('equal overlaps go to the first of the list, the oldest', () => {
    const older = { id: 'older', a: area(15, 0), b: area(5, 5) };
    const newer = { id: 'newer', a: area(3, 3), b: area(18, 0) };
    const ogre = box(3, 3, 3, 3);
    expect(touchedPortal(ogre, [older, newer])).toEqual({ portalId: 'older', side: 'b' });
  });

  it('a scene without portals gives null', () => {
    expect(touchedPortal(box(3, 3), [])).toBeNull();
  });
});

describe('enteredPortal', () => {
  it('stepping from outside onto an end enters it', () => {
    const entered = enteredPortal(box(2, 3), box(3, 3), [STAIRS]);
    expect(entered).toEqual({ portalId: 'stairs', side: 'a' });
  });

  it('moving between two cells of the same end enters nothing', () => {
    expect(enteredPortal(box(3, 3), box(4, 3), [STAIRS])).toBeNull();
  });

  it('going straight from end a to end b of the pair enters b', () => {
    const entered = enteredPortal(box(3, 3), box(12, 8), [STAIRS]);
    expect(entered).toEqual({ portalId: 'stairs', side: 'b' });
  });

  it('stepping out of the portal enters nothing', () => {
    expect(enteredPortal(box(4, 3), box(5, 3), [STAIRS])).toBeNull();
  });

  it('a big token still on its portal that reaches a second one enters the second', () => {
    const trapdoor = { id: 'trapdoor', a: area(6, 3), b: area(18, 0) };
    const entered = enteredPortal(box(3, 3, 3, 3), box(4, 3, 3, 3), [STAIRS, trapdoor]);
    expect(entered).toEqual({ portalId: 'trapdoor', side: 'a' });
  });
});

function verticalLine(x: number, fromRow: number, height: number, doorState?: DoorState): Wall {
  return wall({
    kind: doorState ? 'door' : 'wall',
    shape: 'line',
    x,
    y: fromRow,
    width: 0,
    height,
    points: [
      [0, 0],
      [0, height],
    ],
    doorState: doorState ?? null,
  });
}

function boxedIn(col: number, row: number): Wall {
  return wall({
    kind: 'wall',
    shape: 'rectangle',
    x: col,
    y: row,
    width: 1,
    height: 1,
    points: null,
    doorState: null,
  });
}

type Arrival = Parameters<typeof portalArrival>[0];

function arriveAt(exit: TokenBox, changes: Partial<Arrival> = {}) {
  const open = { exit, footprints: [ONE], occupied: [], scene: SCENE_20_BY_12, walls: [] };
  return portalArrival({ ...open, ...changes });
}

describe('portalArrival', () => {
  it('a free 1×1 exit receives the token on its own cell', () => {
    expect(arriveAt(area(5, 5))).toEqual([cell(5, 5)]);
  });

  it.each([
    ['2×1', area(5, 5, 2, 1), cell(6, 5)],
    ['1×2', area(5, 5, 1, 2), cell(5, 6)],
    ['3×3', area(5, 5, 3, 3), cell(6, 6)],
  ])('a %s exit receives the token on the cell holding its center', (_size, exit, expected) => {
    expect(arriveAt(exit)).toEqual([expected]);
  });

  it('a taken exit cell sends the token to the nearest free one', () => {
    expect(arriveAt(area(5, 5), { occupied: [box(5, 5), box(6, 5)] })).toEqual([cell(5, 6)]);
  });

  it('a group of three gets three cells in the order it was given', () => {
    const footprints = [ONE, tokenSize(2, 2), ONE];
    const arrival = arriveAt(area(5, 5), { footprints });
    expect(arrival).toEqual([cell(5, 5), cell(6, 5), cell(5, 6)]);
  });

  it('a wall against the exit keeps the token off the nearer cell behind it', () => {
    const walls = [verticalLine(6, 0, 12)];
    expect(arriveAt(area(5, 5), { occupied: [box(5, 5)], walls })).toEqual([cell(5, 6)]);
  });

  it('a wall through the middle of a 2×1 exit keeps the token on the side of the center cell', () => {
    const walls = [verticalLine(6, 0, 12)];
    const occupied = [box(6, 5), box(7, 5), box(6, 6)];
    expect(arriveAt(area(5, 5, 2, 1), { occupied, walls })).toEqual([cell(6, 4)]);
  });

  it.each([
    ['closed', 'below', cell(5, 6)],
    ['locked', 'below', cell(5, 6)],
    ['open', 'past the door', cell(6, 5)],
  ] as const)('with the door on the right %s the token lands %s', (doorState, _where, expected) => {
    const walls = [verticalLine(6, 5, 1, doorState)];
    expect(arriveAt(area(5, 5), { occupied: [box(5, 5)], walls })).toEqual([expected]);
  });

  it('an exit walled in and taken gives null', () => {
    const walls = [boxedIn(5, 5)];
    expect(arriveAt(area(5, 5), { occupied: [box(5, 5)], walls })).toBeNull();
  });

  it('a 2×2 token, whose center only lands on or past the walls around the exit, gives null', () => {
    const walls = [boxedIn(5, 5)];
    expect(arriveAt(area(5, 5), { footprints: [tokenSize(2, 2)], walls })).toBeNull();
  });

  it('three tokens with room for two give null, not a partial list', () => {
    const scene = { widthCells: 2, heightCells: 1 };
    expect(arriveAt(area(0, 0), { footprints: [ONE, ONE, ONE], scene })).toBeNull();
  });

  it.each([
    ['column', { widthCells: 5, heightCells: 12 }],
    ['row', { widthCells: 20, heightCells: 5 }],
  ])('an exit left past the last %s by a shrunken scene gives null', (_axis, scene) => {
    expect(arriveAt(area(5, 5), { scene })).toBeNull();
  });
});
