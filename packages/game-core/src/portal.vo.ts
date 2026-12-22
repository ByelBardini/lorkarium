import { boxesOverlap } from './free-cells';
import { footprintFits, type SceneSize } from './grid';
import type { TokenBox } from './token-resize';

/** The longest side of a portal end, in whole cells. */
export const PORTAL_SIDE_MAX = 10;

/** Builds the area of one portal end, always on the grid: whole cells, sides from 1 to 10.
 *
 *  Example: `portalArea({ col: 3, row: 4, width: 2, height: 1 })` → `{ col: 3, row: 4, width: 2, height: 1 }` */
export function portalArea({ col, row, width, height }: TokenBox): TokenBox {
  assertPortalCorner('col', col);
  assertPortalCorner('row', row);
  assertPortalSide('width', width);
  assertPortalSide('height', height);
  return Object.freeze({ col, row, width, height });
}

/** Whether the two ends of a pair stay inside the scene and share no cell; edge to edge fits.
 *
 *  Example: `portalPairFits(portalArea({ col: 0, row: 0, width: 2, height: 1 }), portalArea({ col: 2, row: 0, width: 1, height: 1 }), { widthCells: 20, heightCells: 12 })` → `true` */
export function portalPairFits(a: TokenBox, b: TokenBox, scene: SceneSize): boolean {
  return endFits(a, scene) && endFits(b, scene) && !boxesOverlap(a, b);
}

function endFits(end: TokenBox, scene: SceneSize): boolean {
  return footprintFits(scene, end, end);
}

function assertPortalCorner(axis: 'col' | 'row', value: number): void {
  if (Number.isInteger(value) && value >= 0) return;
  throw new RangeError(`Portal ${axis} ${String(value)} is invalid: expected a whole number ≥ 0.`);
}

function assertPortalSide(axis: 'width' | 'height', value: number): void {
  if (Number.isInteger(value) && value >= 1 && value <= PORTAL_SIDE_MAX) return;
  throw new RangeError(
    `Portal ${axis} ${String(value)} is invalid: ` +
      `expected a whole number from 1 to ${String(PORTAL_SIDE_MAX)}.`,
  );
}
