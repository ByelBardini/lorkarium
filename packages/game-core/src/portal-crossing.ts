import { cell, type Cell } from './cell.vo';
import type { Vector2 } from './facing';
import { boxesOverlap, freeCellsAround } from './free-cells';
import type { SceneSize } from './grid';
import { blockedPassage, tokenCenter } from './passage';
import type { TokenBox } from './token-resize';
import type { TokenSize } from './token-size.vo';
import type { Wall } from './wall.vo';

export type PortalSide = 'a' | 'b';
/** A pair of linked ends, each an area on the same scene. */
export type PortalPair = Readonly<{ id: string; a: TokenBox; b: TokenBox }>;
/** One end of a pair: what a token touches or enters. */
export type PortalEnd = Readonly<{ portalId: string; side: PortalSide }>;

/** Everything that decides where tokens come out: the area of the end they leave by, their sizes,
 *  the boxes already taken around it and the scene with its walls. */
export type PortalExit = Readonly<{
  exit: TokenBox;
  footprints: readonly TokenSize[];
  occupied: readonly TokenBox[];
  scene: SceneSize;
  walls: readonly Wall[];
}>;

type PlacedEnd = PortalEnd & Readonly<{ area: TokenBox }>;

/** The portal end a token stands on: the one it shares most area with and, on a tie, the first of
 *  `portals` (creation order, so the oldest). Edge to edge is not touching.
 *
 *  Example: `touchedPortal({ col: 4, row: 3, width: 1, height: 1 }, [stairs])` → `{ portalId: 'stairs', side: 'a' }` */
export function touchedPortal(token: TokenBox, portals: readonly PortalPair[]): PortalEnd | null {
  return mostCovered(token, portals.flatMap(endsOf));
}

/** The portal end a move got into: touched by `after` and not by `before`, so walking inside a
 *  portal enters nothing and going from one end straight to the other enters that other.
 *
 *  Example: `enteredPortal(besideStairs, onStairs, [stairs])` → `{ portalId: 'stairs', side: 'a' }` */
export function enteredPortal(
  before: TokenBox,
  after: TokenBox,
  portals: readonly PortalPair[],
): PortalEnd | null {
  const newEnds = portals.flatMap(endsOf).filter(({ area }) => !boxesOverlap(before, area));
  return mostCovered(after, newEnds);
}

/** Where a group comes out of a portal end: the cell holding the exit's center or the nearest free
 *  ones, never past a wall that bars movement. Follows the order of `footprints`; `null` when any
 *  of them has no room or the scene shrank and left the exit's center outside.
 *
 *  Example: `portalArrival({ exit: portalArea({ col: 5, row: 5, width: 2, height: 1 }), footprints: [tokenSize(1, 1)], occupied: [], scene, walls: [] })` → `[(6, 5)]` */
export function portalArrival(arrival: PortalExit): Cell[] | null {
  const { exit, footprints, occupied, scene, walls } = arrival;
  const center = centerCellOf(exit);
  if (center.col >= scene.widthCells || center.row >= scene.heightCells) return null;
  // The leg starts at the middle of the cell, not of the exit: on an even side the exit's own
  // center falls on a grid line, where walls stand.
  const start: Vector2 = { x: center.col + 0.5, y: center.row + 0.5 };
  const reachable = (origin: Cell, size: TokenSize): boolean =>
    blockedPassage([start, tokenCenter(origin, size)], walls) === null;
  return freeCellsAround(center, footprints, occupied, scene, reachable);
}

function centerCellOf({ col, row, width, height }: TokenBox): Cell {
  return cell(Math.floor(col + width / 2), Math.floor(row + height / 2));
}

function endsOf({ id, a, b }: PortalPair): PlacedEnd[] {
  return [
    { portalId: id, side: 'a', area: a },
    { portalId: id, side: 'b', area: b },
  ];
}

function mostCovered(token: TokenBox, ends: readonly PlacedEnd[]): PortalEnd | null {
  let chosen: PlacedEnd | null = null;
  let widest = 0;
  for (const end of ends) {
    const shared = sharedArea(token, end.area);
    if (shared <= widest) continue;
    chosen = end;
    widest = shared;
  }
  return chosen && { portalId: chosen.portalId, side: chosen.side };
}

function sharedArea(left: TokenBox, right: TokenBox): number {
  if (!boxesOverlap(left, right)) return 0;
  const width =
    Math.min(left.col + left.width, right.col + right.width) - Math.max(left.col, right.col);
  const height =
    Math.min(left.row + left.height, right.row + right.height) - Math.max(left.row, right.row);
  return width * height;
}
