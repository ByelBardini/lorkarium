import type { BoardStateDto, PortalDto, TokenDto } from '@lorkarium/contracts';
import type { BoardEvent } from '@/services/board-events';

/** How many times each token crossed a portal while this board is open, by token id (absent:
 *  never). The renderer compares it: a token whose count rose shows up in its cell, no slide. */
export type TeleportCounts = Readonly<Record<string, number>>;

export const NO_TELEPORTS: TeleportCounts = {};

/** What a portal event changes on the board, or `null` when the event is none of these. A pair
 *  this board does not have keeps the very array.
 *
 *  Example: `portalChangesOf(board, { type: 'portalDeleted', payload })?.portals` */
export function portalChangesOf(
  board: BoardStateDto,
  event: BoardEvent,
): Partial<BoardStateDto> | null {
  switch (event.type) {
    case 'portalCreated':
      return { portals: [...board.portals, event.payload.portal] };
    case 'portalUpdated':
      return { portals: withPortal(board.portals, event.payload.portal) };
    case 'portalDeleted':
      return { portals: withoutPortal(board.portals, event.payload.portalId) };
    default:
      return null;
  }
}

/** The counts after `event`: one more for each token of this board it teleported. Any other event
 *  keeps the very object.
 *
 *  Example: `withTeleports(state.teleports, board.tokens, event)` */
export function withTeleports(
  counts: TeleportCounts,
  tokens: readonly TokenDto[],
  event: BoardEvent,
): TeleportCounts {
  if (event.type !== 'tokensTeleported') return counts;
  const crossed = event.payload.moves
    .map(({ tokenId }) => tokenId)
    .filter((tokenId) => tokens.some(({ id }) => id === tokenId));
  if (crossed.length === 0) return counts;
  return { ...counts, ...Object.fromEntries(crossed.map((id) => [id, (counts[id] ?? 0) + 1])) };
}

function withPortal(portals: PortalDto[], portal: PortalDto): PortalDto[] {
  if (!portals.some(({ id }) => id === portal.id)) return portals;
  return portals.map((current) => (current.id === portal.id ? portal : current));
}

function withoutPortal(portals: PortalDto[], portalId: string): PortalDto[] {
  if (!portals.some(({ id }) => id === portalId)) return portals;
  return portals.filter(({ id }) => id !== portalId);
}
