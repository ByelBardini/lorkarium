import type { PortalDto, PortalEndDto } from '@lorkarium/contracts';
import {
  PORTAL_SIDE_MAX,
  footprintFits,
  portalPairFits,
  type PortalSide,
  type SceneSize,
} from '@lorkarium/game-core';

/** The measure of an end the master types. */
export type PortalMeasure = 'width' | 'height';

/** The letter of each end, as the master reads it on the map and in the panel. */
export const PORTAL_LETTER: Readonly<Record<PortalSide, 'A' | 'B'>> = { a: 'A', b: 'B' };

const WHOLE_CELLS = `Use casas inteiras, de 1 a ${String(PORTAL_SIDE_MAX)}.`;
const OUT_OF_GRID = 'Com esse tamanho, o portal sai do grid.';

export type TypedPortalSize =
  Readonly<{ ok: true; cells: number }> | Readonly<{ ok: false; error: string }>;

/** What was typed as the `measure` of one end, checked before it is sent: whole cells from 1 to 10,
 *  the end inside the grid and off the other end.
 *
 *  Example: `parsePortalSize('2', { portal, side: 'a', measure: 'width', scene }) // { ok: true, cells: 2 }` */
export function parsePortalSize(
  typed: string,
  at: Readonly<{ portal: PortalDto; side: PortalSide; measure: PortalMeasure; scene: SceneSize }>,
): TypedPortalSize {
  const text = typed.trim();
  const cells = /^\d+$/.test(text) ? Number(text) : 0;
  if (cells < 1 || cells > PORTAL_SIDE_MAX) return { ok: false, error: WHOLE_CELLS };
  const end: PortalEndDto = { ...at.portal[at.side], [at.measure]: cells };
  if (!footprintFits(at.scene, end, end)) return { ok: false, error: OUT_OF_GRID };
  const other = at.side === 'a' ? 'b' : 'a';
  if (portalPairFits(end, at.portal[other], at.scene)) return { ok: true, cells };
  return { ok: false, error: `Com esse tamanho, ele cobre o portal ${PORTAL_LETTER[other]}.` };
}
