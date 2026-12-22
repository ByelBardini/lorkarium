import { describe, expect, it } from 'vitest';
import { cell } from '@lorkarium/game-core';
import { CELL_WORLD_SIZE } from '@/renderer/camera';
import { portalImageSizeOf, portalViewsOf, topPortalAt } from '@/renderer/portal-view';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
} from '../support/portal-fixtures';

const CELL = CELL_WORLD_SIZE;
const VIOLET = 0x9a86b8;
const MOSS = 0x7f9a7a;
const MASTER = { viewer: { isMaster: true }, tool: 'portals' } as const;
const PLAYER = { viewer: { isMaster: false }, tool: 'select' } as const;
const RUNE_ID = '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c1d';

// World px of a point given in cells.
function at(x: number, y: number) {
  return { x: x * CELL, y: y * CELL };
}

describe('portalViewsOf, a confirmed pair', () => {
  it('a pair gives its two ends, each with its cells and the color of the pair', () => {
    const { ends } = portalViewsOf({ ...MASTER, portals: [towerStairs()] });

    expect(ends).toMatchObject([
      {
        portalId: TOWER_STAIRS_ID,
        side: 'a',
        area: { col: 5, row: 4, width: 2, height: 1 },
        color: VIOLET,
        imageUrl: null,
      },
      {
        portalId: TOWER_STAIRS_ID,
        side: 'b',
        area: { col: 12, row: 8, width: 1, height: 1 },
        color: VIOLET,
        imageUrl: null,
      },
    ]);
  });

  it('only the end with an image carries its url', () => {
    const portal = towerStairs();
    const portals = [{ ...portal, b: { ...portal.b, imageAssetId: RUNE_ID } }];

    expect(portalViewsOf({ ...MASTER, portals }).ends.map(({ imageUrl }) => imageUrl)).toEqual([
      null,
      `/api/assets/${RUNE_ID}`,
    ]);
  });

  it('the master reads A and B on the ends, a player reads no letter', () => {
    const portals = [towerStairs()];

    expect(portalViewsOf({ ...MASTER, portals }).ends.map(({ letter }) => letter)).toEqual([
      'A',
      'B',
    ]);
    expect(portalViewsOf({ ...PLAYER, portals }).ends.map(({ letter }) => letter)).toEqual([
      null,
      null,
    ]);
  });

  it('a hidden pair is faded for the master, a shown one is not', () => {
    const portals = [towerStairs({ hidden: true }), cellarHatch()];

    expect(portalViewsOf({ ...MASTER, portals }).ends.map(({ faded }) => faded)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('portalViewsOf, the pair picked', () => {
  const portals = [towerStairs(), cellarHatch()];

  it('outlines its two ends alone and links their centers in its color', () => {
    const view = portalViewsOf({ ...MASTER, portals, selectedPortalId: CELLAR_HATCH_ID });

    expect(view.ends.map(({ selected }) => selected)).toEqual([false, false, true, true]);
    expect(view.link).toEqual({ from: at(1.5, 1.5), to: at(9.5, 2.5), color: MOSS });
  });

  it('the link of a 2×1 end leaves from the middle of its two cells', () => {
    const view = portalViewsOf({ ...MASTER, portals, selectedPortalId: TOWER_STAIRS_ID });

    expect(view.link).toEqual({ from: at(6, 4.5), to: at(12.5, 8.5), color: VIOLET });
  });

  it('with another tool nothing is outlined nor linked', () => {
    const view = portalViewsOf({
      ...MASTER,
      tool: 'select',
      portals,
      selectedPortalId: TOWER_STAIRS_ID,
    });

    expect(view.ends.map(({ selected }) => selected)).toEqual([false, false, false, false]);
    expect(view.link).toBeNull();
  });

  it('a picked pair that left the board links nothing', () => {
    const view = portalViewsOf({
      ...MASTER,
      portals: [cellarHatch()],
      selectedPortalId: TOWER_STAIRS_ID,
    });

    expect(view.link).toBeNull();
  });
});

describe('portalViewsOf, an end being dragged', () => {
  const portals = [towerStairs(), cellarHatch()];
  const portalPreview = { portalId: TOWER_STAIRS_ID, side: 'b', cell: cell(14, 3) } as const;

  it('moves that end alone, keeping its size', () => {
    const { ends } = portalViewsOf({ ...MASTER, portals, portalPreview });

    expect(ends.map(({ area }) => area)).toEqual([
      { col: 5, row: 4, width: 2, height: 1 },
      { col: 14, row: 3, width: 1, height: 1 },
      { col: 1, row: 1, width: 1, height: 1 },
      { col: 9, row: 2, width: 1, height: 1 },
    ]);
  });

  it('the link follows the end', () => {
    const view = portalViewsOf({
      ...MASTER,
      portals,
      portalPreview,
      selectedPortalId: TOWER_STAIRS_ID,
    });

    expect(view.link?.to).toEqual(at(14.5, 3.5));
  });
});

describe('portalViewsOf, a pair being created', () => {
  const A_PUT = { color: 'violet', a: cell(11, 9), b: null } as const;

  it('the A already put shows alone, 1×1, with no pair to pick and no link', () => {
    const view = portalViewsOf({ ...MASTER, portals: [], portalDraft: A_PUT });

    expect(view.ends).toMatchObject([
      {
        portalId: null,
        side: 'a',
        area: { col: 11, row: 9, width: 1, height: 1 },
        color: VIOLET,
        letter: 'A',
        faded: false,
      },
    ]);
    expect(view.link).toBeNull();
  });

  it('the B under the pointer is a faded shadow linked to the A', () => {
    const portalDraft = { ...A_PUT, b: cell(19, 3) };
    const view = portalViewsOf({ ...MASTER, portals: [], portalDraft });

    expect(view.ends[1]).toMatchObject({
      portalId: null,
      side: 'b',
      area: { col: 19, row: 3, width: 1, height: 1 },
      letter: 'B',
      faded: true,
    });
    expect(view.link).toEqual({ from: at(11.5, 9.5), to: at(19.5, 3.5), color: VIOLET });
  });

  it('it is drawn over the pairs of the board', () => {
    const { ends } = portalViewsOf({ ...MASTER, portals: [towerStairs()], portalDraft: A_PUT });

    expect(ends.map(({ portalId }) => portalId)).toEqual([TOWER_STAIRS_ID, TOWER_STAIRS_ID, null]);
  });

  it('with another tool it does not show', () => {
    const view = portalViewsOf({ ...MASTER, tool: 'ruler', portals: [], portalDraft: A_PUT });

    expect(view.ends).toEqual([]);
  });
});

describe('portalViewsOf, the same input', () => {
  const portals = [towerStairs(), cellarHatch()];

  it('the same portals, pick and drag give the very same view', () => {
    const inputs = () => ({
      ...MASTER,
      portals,
      selectedPortalId: TOWER_STAIRS_ID,
      portalPreview: { portalId: TOWER_STAIRS_ID, side: 'a', cell: cell(2, 2) } as const,
    });

    const first = portalViewsOf(inputs());

    expect(portalViewsOf(inputs())).toBe(first);
  });

  it('for whoever does not use the tool, swapping select for the ruler keeps the very same view', () => {
    const selecting = portalViewsOf({ ...PLAYER, portals });

    expect(portalViewsOf({ ...PLAYER, tool: 'ruler', portals })).toBe(selecting);
  });

  it('a board without portals keeps the very same empty view', () => {
    expect(portalViewsOf(PLAYER)).toBe(portalViewsOf({ ...MASTER }));
    expect(portalViewsOf(PLAYER)).toEqual({ ends: [], link: null });
  });

  it('another viewer of the same portals does not get the view of the master', () => {
    const master = portalViewsOf({ ...MASTER, portals });

    expect(portalViewsOf({ ...PLAYER, portals })).not.toBe(master);
  });
});

describe('portalViewsOf, the master seeing as a player', () => {
  const portals = [towerStairs({ hidden: true }), cellarHatch()];
  const PREVIEWING = { ...MASTER, tool: 'select', sightPreview: true, portals } as const;

  it('a hidden pair is not there, and the one in sight has no letters', () => {
    const { ends } = portalViewsOf(PREVIEWING);

    expect(ends.map(({ portalId, letter }) => [portalId, letter])).toEqual([
      [CELLAR_HATCH_ID, null],
      [CELLAR_HATCH_ID, null],
    ]);
  });

  it('nothing answers a right click on the hidden pair', () => {
    expect(topPortalAt(portalViewsOf(PREVIEWING).ends, at(5.5, 4.5))).toBeNull();
  });

  it('with the portals tool on, everything shows as usual', () => {
    const view = portalViewsOf({ ...PREVIEWING, tool: 'portals' });

    expect(view.ends.map(({ letter }) => letter)).toEqual(['A', 'B', 'A', 'B']);
  });

  it('the same portals give the very same view, and another one once the preview is off', () => {
    const previewed = portalViewsOf(PREVIEWING);

    expect(portalViewsOf({ ...PREVIEWING })).toBe(previewed);
    expect(portalViewsOf({ ...PREVIEWING, sightPreview: false }).ends).toHaveLength(4);
  });
});

describe('topPortalAt', () => {
  const { ends } = portalViewsOf({ ...MASTER, portals: [towerStairs(), cellarHatch()] });

  it.each([
    ['first', 5.1],
    ['second', 6.9],
  ])('the %s cell of a 2×1 end takes the point', (_cell, x) => {
    expect(topPortalAt(ends, at(x, 4.5))).toMatchObject({ portalId: TOWER_STAIRS_ID, side: 'a' });
  });

  it('past the far edge there is no portal', () => {
    expect(topPortalAt(ends, at(7, 4.5))).toBeNull();
  });

  it('of two pairs on the same cell the newest takes the point', () => {
    const newest = cellarHatch({ a: towerStairs().a });
    const stacked = portalViewsOf({ ...MASTER, portals: [towerStairs(), newest] }).ends;

    expect(topPortalAt(stacked, at(5.5, 4.5))?.portalId).toBe(CELLAR_HATCH_ID);
  });

  it('the A of a pair being created is nothing to pick, and lets the pair under it through', () => {
    const portalDraft = { color: 'violet', a: cell(5, 4), b: cell(0, 0) } as const;
    const drafting = portalViewsOf({ ...MASTER, portals: [towerStairs()], portalDraft }).ends;

    expect(topPortalAt(drafting, at(0.5, 0.5))).toBeNull();
    expect(topPortalAt(drafting, at(5.5, 4.5))?.portalId).toBe(TOWER_STAIRS_ID);
  });
});

describe('portalImageSizeOf', () => {
  it.each([
    ['wide', { width: 400, height: 100 }],
    ['tall', { width: 100, height: 400 }],
    ['square', { width: 256, height: 256 }],
  ])('a %s image keeps its proportion', (_shape, image) => {
    const { width, height } = portalImageSizeOf({ width: 2 * CELL, height: CELL }, image);

    expect(width / height).toBeCloseTo(image.width / image.height, 6);
  });

  it('a square image on a 1×1 end stays whole inside the round ring', () => {
    const { width, height } = portalImageSizeOf(
      { width: CELL, height: CELL },
      { width: 256, height: 256 },
    );

    expect(Math.hypot(width, height) / 2).toBeLessThan(CELL / 2);
    expect(width).toBeGreaterThan(CELL * 0.4);
  });

  it('a wide image uses the length of a 3×1 end', () => {
    const image = { width: 300, height: 100 };
    const long = portalImageSizeOf({ width: 3 * CELL, height: CELL }, image);

    expect(long.width).toBeGreaterThan(
      portalImageSizeOf({ width: CELL, height: CELL }, image).width,
    );
  });
});
