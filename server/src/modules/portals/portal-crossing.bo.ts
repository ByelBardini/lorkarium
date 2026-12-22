import {
  portalArrival,
  tokenSize,
  touchedPortal,
  type Cell,
  type PortalPair,
  type PortalSide,
  type SceneSize,
  type TokenBox,
  type Wall,
} from '@lorkarium/game-core';
import { fittingCountOf } from '../tokens/character-placement.bo';
import { NoFreeCellsError } from '../tokens/tokens.error';
import type { TokenLayerPo } from '../tokens/tokens.po';
import { NotOnPortalError } from './portals.error';

/** A token as the crossing reads it: its box now and the layer that says whether it takes room. */
export type StandingToken = TokenBox & Readonly<{ id: string; layer: TokenLayerPo }>;

/** A group about to cross `pair`, and everything on the grid that decides where it lands. */
export type PortalCrossing = Readonly<{
  sceneId: string;
  scene: SceneSize;
  pair: PortalPair;
  crossing: readonly StandingToken[];
  /** Every token of the grid, the crossing ones too. */
  onGrid: readonly StandingToken[];
  walls: readonly Wall[];
}>;

export type CrossedToken = Readonly<{ tokenId: string; col: number; row: number }>;

/** Where each token of the group lands on the other end, in the order sent, all or nothing: one off
 *  the end the first stands on is NOT_ON_PORTAL; without a cell for every one, NO_FREE_CELLS. Only
 *  the other tokens of the Tokens layer take room, and nobody lands past a wall, the master too.
 *
 *  Example: `crossPortal({ sceneId, scene, pair, crossing: [lyra], onGrid, walls }) // [{ tokenId, col: 12, row: 8 }]` */
export function crossPortal(group: PortalCrossing): CrossedToken[] {
  const entry = sharedEndOf(group.pair, group.crossing);
  const exit = entry === 'a' ? group.pair.b : group.pair.a;
  const cells = landingCells(group, exit);
  return group.crossing.flatMap(({ id }, index) => {
    const landed = cells[index];
    return landed ? [{ tokenId: id, col: landed.col, row: landed.row }] : [];
  });
}

// The end the first token stands on, once every other one is seen on it too.
function sharedEndOf(pair: PortalPair, crossing: readonly StandingToken[]): PortalSide | null {
  const ends = crossing.map((token) => touchedPortal(token, [pair])?.side ?? null);
  const expected = ends[0] ?? null;
  crossing.forEach(({ id }, index) => {
    const stands = ends[index] ?? null;
    if (stands === null || stands !== expected)
      throw new NotOnPortalError(pair.id, id, stands, expected);
  });
  return expected;
}

function landingCells(group: PortalCrossing, exit: TokenBox): readonly Cell[] {
  const { sceneId, scene, crossing, walls } = group;
  const footprints = crossing.map(({ width, height }) => tokenSize(width, height));
  const arrival = { exit, occupied: occupiedBoxes(group), scene, walls };
  const cells = portalArrival({ ...arrival, footprints });
  if (cells) return cells;
  const fits = (count: number): boolean =>
    portalArrival({ ...arrival, footprints: footprints.slice(0, count) }) !== null;
  const wanted = footprints.length;
  throw new NoFreeCellsError(sceneId, wanted - fittingCountOf(wanted, fits), wanted);
}

function occupiedBoxes({ crossing, onGrid }: PortalCrossing): StandingToken[] {
  const leaving = new Set(crossing.map(({ id }) => id));
  return onGrid.filter(({ id, layer }) => layer === 'tokens' && !leaving.has(id));
}
