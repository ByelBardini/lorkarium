import { describe, expect, it } from 'vitest';
import { PORTAL_SIDE_MAX, portalArea, portalPairFits } from '../src/portal.vo';

const SCENE_20_BY_12 = { widthCells: 20, heightCells: 12 };

describe('portalArea', () => {
  it.each([
    [2, 1],
    [1, 3],
    [10, 10],
  ])('a %s×%s end at (3, 4) is kept as given', (width, height) => {
    const area = portalArea({ col: 3, row: 4, width, height });
    expect(area).toEqual({ col: 3, row: 4, width, height });
  });

  it('the area cannot be changed after it is built', () => {
    expect(Object.isFrozen(portalArea({ col: 0, row: 0, width: 1, height: 1 }))).toBe(true);
  });

  it('only the box is kept when the end carries other fields', () => {
    const end = { col: 3, row: 4, width: 2, height: 1, imageAssetId: 'asset-1' };
    expect(portalArea(end)).toEqual({ col: 3, row: 4, width: 2, height: 1 });
  });

  it.each([0, 11, 1.5, Number.NaN])('a side of %s is refused citing the value', (side) => {
    const expected = `${String(side)} is invalid: expected a whole number from 1 to 10.`;
    const wide = () => portalArea({ col: 0, row: 0, width: side, height: 1 });
    const tall = () => portalArea({ col: 0, row: 0, width: 1, height: side });
    expect(wide).toThrow(new RangeError(`Portal width ${expected}`));
    expect(tall).toThrow(new RangeError(`Portal height ${expected}`));
  });

  it.each([-1, 2.5])('a corner coordinate of %s is refused citing the value', (value) => {
    const expected = `${String(value)} is invalid: expected a whole number ≥ 0.`;
    const byCol = () => portalArea({ col: value, row: 0, width: 1, height: 1 });
    const byRow = () => portalArea({ col: 0, row: value, width: 1, height: 1 });
    expect(byCol).toThrow(new RangeError(`Portal col ${expected}`));
    expect(byRow).toThrow(new RangeError(`Portal row ${expected}`));
  });

  it('the longest side is 10 cells', () => {
    expect(PORTAL_SIDE_MAX).toBe(10);
  });
});

describe('portalPairFits', () => {
  const twoWide = (col: number, row: number) => portalArea({ col, row, width: 2, height: 1 });

  it('two ends apart inside the scene fit', () => {
    expect(portalPairFits(twoWide(0, 0), twoWide(18, 11), SCENE_20_BY_12)).toBe(true);
  });

  it('two ends side by side, sharing only an edge, fit', () => {
    expect(portalPairFits(twoWide(3, 3), twoWide(5, 3), SCENE_20_BY_12)).toBe(true);
  });

  it('two ends sharing a cell do not fit', () => {
    expect(portalPairFits(twoWide(3, 3), twoWide(4, 3), SCENE_20_BY_12)).toBe(false);
  });

  it.each([
    ['first', twoWide(19, 0), twoWide(0, 0)],
    ['second', twoWide(0, 0), twoWide(19, 0)],
  ])('a 2×1 on the last column does not fit as the %s end', (_end, a, b) => {
    expect(portalPairFits(a, b, SCENE_20_BY_12)).toBe(false);
  });
});
