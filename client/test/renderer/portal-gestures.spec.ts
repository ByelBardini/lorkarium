import { beforeEach, describe, expect, it } from 'vitest';
import { cell } from '@lorkarium/game-core';
import type { BoardIntent } from '@/renderer/board-renderer';
import { CELL_WORLD_SIZE } from '@/renderer/camera';
import { PortalGestures } from '@/renderer/portal-gestures';
import { portalViewsOf, topPortalAt, type PickablePortalEnd } from '@/renderer/portal-view';
import { TOWER_STAIRS_ID, towerStairs } from '../support/portal-fixtures';

const CELL = CELL_WORLD_SIZE;
const SCENE = { widthCells: 20, heightCells: 12 };

// The pointer over (x, y) in cells at zoom 1: screen = world.
function at(x: number, y: number) {
  return { x: x * CELL, y: y * CELL };
}

function stairsEnd(side: 'a' | 'b'): PickablePortalEnd {
  const stairs = towerStairs();
  const { col, row } = stairs[side];
  const { ends } = portalViewsOf({
    viewer: { isMaster: true },
    tool: 'portals',
    portals: [stairs],
  });
  const end = topPortalAt(ends, at(col + 0.5, row + 0.5));
  if (!end) throw new Error(`expected the end ${side} of the stairs, found none`);
  return end;
}

let intents: BoardIntent[];
let gestures: PortalGestures;

beforeEach(() => {
  intents = [];
  gestures = new PortalGestures((intent) => intents.push(intent));
});

describe('PortalGestures on the empty board', () => {
  function click(x: number, y: number): void {
    gestures.press(SCENE, at(x, y), at(x, y), null);
    gestures.release();
  }

  it('a click picks the cell under it', () => {
    click(5.9, 3.1);

    expect(intents).toEqual([{ kind: 'portalSpotPicked', col: 5, row: 3 }]);
  });

  it('a click past the edge of the grid picks nothing', () => {
    click(20.5, 3);

    expect(intents).toEqual([]);
  });

  it('a drag that starts there picks nothing', () => {
    gestures.press(SCENE, at(5, 5), at(5, 5), null);
    gestures.move(at(7, 5), at(7, 5));
    gestures.release();

    expect(intents).toEqual([]);
  });
});

describe('PortalGestures on an end', () => {
  // The A of the stairs is the 2×1 at (5, 4), held by its second cell.
  const HELD = at(6.5, 4.5);

  function dragTo(x: number, y: number): void {
    gestures.press(SCENE, HELD, HELD, stairsEnd('a'));
    gestures.move(at(x, y), at(x, y));
  }

  it('a click on it picks the pair', () => {
    gestures.press(SCENE, HELD, HELD, stairsEnd('a'));
    gestures.release();

    expect(intents).toEqual([{ kind: 'portalPicked', portalId: TOWER_STAIRS_ID }]);
  });

  it('a hand that trembles 3 px still picks', () => {
    const near = { x: HELD.x + 3, y: HELD.y };
    gestures.press(SCENE, HELD, HELD, stairsEnd('a'));
    gestures.move(near, near);
    gestures.release();

    expect(intents).toEqual([{ kind: 'portalPicked', portalId: TOWER_STAIRS_ID }]);
  });

  it('dragged two cells right, the corner goes two cells right, wherever it was held', () => {
    dragTo(8.5, 4.5);

    expect(intents).toEqual([
      { kind: 'portalMovePreviewed', portalId: TOWER_STAIRS_ID, side: 'a', cell: cell(7, 4) },
    ]);
  });

  it('moving inside one cell says it once', () => {
    dragTo(8.2, 4.5);
    gestures.move(at(8.4, 4.6), at(8.4, 4.6));
    gestures.move(at(8.8, 4.2), at(8.8, 4.2));

    expect(intents).toHaveLength(1);
  });

  it.each([
    ['right', 30, 4.5, cell(18, 4)],
    ['bottom', 6.5, 30, cell(5, 11)],
    ['left', -9, 4.5, cell(0, 4)],
    ['top', 6.5, -9, cell(5, 0)],
  ])('past the %s edge the 2×1 stops whole inside the grid', (_edge, x, y, corner) => {
    dragTo(x, y);

    expect(intents.at(-1)).toMatchObject({ kind: 'portalMovePreviewed', cell: corner });
  });

  it('released, it is dropped where it shows', () => {
    dragTo(30, 6.5);
    gestures.release();

    expect(intents.at(-1)).toEqual({
      kind: 'portalDropped',
      portalId: TOWER_STAIRS_ID,
      side: 'a',
      col: 18,
      row: 6,
    });
  });

  it('the B is dropped as the B', () => {
    const held = at(12.5, 8.5);
    gestures.press(SCENE, held, held, stairsEnd('b'));
    gestures.move(at(13.5, 8.5), at(13.5, 8.5));
    gestures.release();

    expect(intents.at(-1)).toMatchObject({ kind: 'portalDropped', side: 'b', col: 13, row: 8 });
  });

  it('Esc puts it back, and the release after it drops nothing', () => {
    dragTo(8.5, 4.5);
    intents = [];

    expect(gestures.cancel()).toBe(true);
    expect(gestures.release()).toBe(false);
    expect(intents).toEqual([
      { kind: 'portalMovePreviewed', portalId: TOWER_STAIRS_ID, side: 'a', cell: null },
    ]);
  });
});

describe('PortalGestures with no press held', () => {
  it('takes no move, no release and no Esc', () => {
    expect(gestures.move(at(1, 1), at(1, 1))).toBe(false);
    expect(gestures.release()).toBe(false);
    expect(gestures.cancel()).toBe(false);
  });
});
