import type { DrawingColorDto, PortalDto } from '@lorkarium/contracts';
import type { Cell, PortalSide, TokenBox } from '@lorkarium/game-core';
import { drawingColorValue } from '@/lib/drawing-style';
import { assetUrlOf } from '@/services/assets-api';
import type { BoardViewTool } from './board-view';
import type { Point, Size } from './camera';
import { tokenCenterOf, tokenContains } from './token-box';

/** From the edge of the cells to the middle of the ring, and the width of the ring (world px). */
export const PORTAL_RING_INSET = 5;
export const PORTAL_RING_WIDTH = 4;

/** One end of a pair as drawn: its cells, the ring in the color of the pair and, inside, its image
 *  or (`null`) the spiral. */
export type PortalEndView = Readonly<{
  /** Its own key on the canvas: the pair and the side. */
  id: string;
  /** `null` for the ends of a pair being created: nothing to pick yet. */
  portalId: string | null;
  side: PortalSide;
  area: TokenBox;
  color: number;
  imageUrl: string | null;
  /** Which end it is, for the master only. */
  letter: 'A' | 'B' | null;
  /** Dashed and dim: a pair hidden from the players, or the B still under the pointer. */
  faded: boolean;
  selected: boolean;
}>;

/** An end of a confirmed pair: what a press or a right click may take. */
export type PickablePortalEnd = PortalEndView & Readonly<{ portalId: string }>;

/** The dashed line between the centers of the two ends (world px). */
export type PortalLinkView = Readonly<{ from: Point; to: Point; color: number }>;

export type PortalBoardView = Readonly<{
  /** Bottom first, in creation order; the pair being created on top. */
  ends: readonly PortalEndView[];
  /** Of the pair picked, or of the one being created; `null` with neither. */
  link: PortalLinkView | null;
}>;

/** Where this viewer drags one end, until the server answers. */
export type PortalMovePreview = Readonly<{ portalId: string; side: PortalSide; cell: Cell }>;

/** The pair being created: the A already put and the B under the pointer (`null`: off the grid). */
export type PortalDraft = Readonly<{ color: DrawingColorDto; a: Cell; b: Cell | null }>;

/** The portals and what this viewer does to them; absent = none. */
export type PortalBoardInput = Readonly<{
  portals?: readonly PortalDto[];
  /** The pair picked with the portals tool. */
  selectedPortalId?: string | null;
  portalPreview?: PortalMovePreview | null;
  portalDraft?: PortalDraft | null;
}>;

type PortalViewInput = PortalBoardInput &
  Readonly<{
    viewer: Readonly<{ isMaster: boolean }>;
    tool: BoardViewTool;
    /** The master sees the table through the eyes of the tokens picked ("Ver como…"). */
    sightPreview?: boolean;
  }>;

const NOTHING: PortalBoardView = { ends: [], link: null };
const NO_PORTALS: readonly PortalDto[] = [];
const LETTERS = { a: 'A', b: 'B' } as const;
const SIDES: readonly PortalSide[] = ['a', 'b'];

// The last view of each `portals` array: the board is built again on every hover and drag, and the
// layer takes the same view as nothing to draw.
const lastViewOf = new WeakMap<
  readonly PortalDto[],
  Readonly<{ key: string; view: PortalBoardView }>
>();

/** The ends of the portals as drawn, and the line of the pair picked. Only the master gets the
 *  letters; the pick and the pair being created show with the portals tool alone. Previewing a
 *  player, the master loses the letters and the hidden pairs too, except with the portals tool on.
 *  The same input gives back the very same view.
 *
 *  Example: `portalViewsOf({ portals, viewer, tool: 'portals', selectedPortalId }).link` */
export function portalViewsOf(input: PortalViewInput): PortalBoardView {
  const portals = input.portals ?? NO_PORTALS;
  const { isMaster } = input.viewer;
  const editing = isMaster && input.tool === 'portals';
  const shown: ShownPortals = {
    asMaster: isMaster && (editing || !input.sightPreview),
    preview: input.portalPreview ?? null,
    selectedPortalId: editing ? (input.selectedPortalId ?? null) : null,
    draft: editing ? (input.portalDraft ?? null) : null,
  };
  const key = JSON.stringify(shown);
  const last = lastViewOf.get(portals);
  if (last?.key === key) return last.view;
  const view = buildPortalViews(portals, shown);
  lastViewOf.set(portals, { key, view });
  return view;
}

/** The newest end under `world` (px), wherever in its cells; a pair being created is not there yet.
 *
 *  Example: `topPortalAt(view.portals.ends, world)?.portalId` */
export function topPortalAt(
  ends: readonly PortalEndView[],
  world: Point,
): PickablePortalEnd | null {
  return ends.filter(isPickable).findLast(({ area }) => tokenContains(area, world)) ?? null;
}

/** How big the image of an end is drawn: whole and in its own proportion, inside the ring.
 *
 *  Example: `portalImageSizeOf({ width: 128, height: 64 }, { width: 256, height: 256 })` → a square */
export function portalImageSizeOf(end: Size, image: Size): Size {
  const rim = 2 * PORTAL_RING_INSET + PORTAL_RING_WIDTH;
  // The square inside a circle has √½ of its diameter: the corners stay off the round ends.
  const corners = (Math.min(end.width, end.height) - rim) * (1 - Math.SQRT1_2);
  const room = { width: end.width - rim - corners, height: end.height - rim - corners };
  const scale = Math.min(room.width / image.width, room.height / image.height);
  return { width: image.width * scale, height: image.height * scale };
}

type ShownPortals = Readonly<{
  /** With the letters and the hidden pairs. */
  asMaster: boolean;
  preview: PortalMovePreview | null;
  selectedPortalId: string | null;
  draft: PortalDraft | null;
}>;

function buildPortalViews(portals: readonly PortalDto[], shown: ShownPortals): PortalBoardView {
  const inSight = shown.asMaster ? portals : portals.filter(({ hidden }) => !hidden);
  const confirmed = inSight.flatMap((portal) =>
    SIDES.map((side) => confirmedEndOf(portal, side, shown)),
  );
  const drafted = shown.draft ? draftEndsOf(shown.draft) : [];
  const ends = [...confirmed, ...drafted];
  if (ends.length === 0) return NOTHING;
  return { ends, link: linkOf(shown.draft ? drafted : confirmed.filter(isSelected)) };
}

function confirmedEndOf(portal: PortalDto, side: PortalSide, shown: ShownPortals): PortalEndView {
  const { preview } = shown;
  const { col, row, width, height, imageAssetId } = portal[side];
  const dragged = preview?.portalId === portal.id && preview.side === side ? preview.cell : null;
  return {
    id: `${portal.id}:${side}`,
    portalId: portal.id,
    side,
    area: { col: dragged?.col ?? col, row: dragged?.row ?? row, width, height },
    color: drawingColorValue(portal.color),
    imageUrl: imageAssetId === null ? null : assetUrlOf(imageAssetId),
    letter: shown.asMaster ? LETTERS[side] : null,
    faded: portal.hidden,
    selected: portal.id === shown.selectedPortalId,
  };
}

function draftEndsOf({ color, a, b }: PortalDraft): PortalEndView[] {
  const put = draftEndOf('a', a, color);
  return b ? [put, { ...draftEndOf('b', b, color), faded: true }] : [put];
}

function draftEndOf(side: PortalSide, { col, row }: Cell, color: DrawingColorDto): PortalEndView {
  return {
    id: `draft:${side}`,
    portalId: null,
    side,
    area: { col, row, width: 1, height: 1 },
    color: drawingColorValue(color),
    imageUrl: null,
    letter: LETTERS[side],
    faded: false,
    selected: false,
  };
}

function linkOf([a, b]: readonly PortalEndView[]): PortalLinkView | null {
  return a && b ? { from: tokenCenterOf(a.area), to: tokenCenterOf(b.area), color: a.color } : null;
}

function isSelected({ selected }: PortalEndView): boolean {
  return selected;
}

function isPickable(end: PortalEndView): end is PickablePortalEnd {
  return end.portalId !== null;
}
