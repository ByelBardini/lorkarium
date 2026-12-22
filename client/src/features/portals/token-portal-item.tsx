import type { TokenDto } from '@lorkarium/contracts';
import { touchedPortal, type PortalEnd } from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import { useShallow } from 'zustand/react/shallow';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { posedTokenOf } from '@/lib/patrol-poses';
import { useBoardInteraction, type BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore, type BoardStoreState } from '@/stores/board-store';
import { crossersOf } from '@/stores/portal-crossing-flow';

export type TokenPortalItemProps = Readonly<{
  token: TokenDto;
  /** The ids the menu acts on: the selection, or the token alone. */
  targetIds: readonly string[];
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
}>;

/** "Atravessar portal" in the token menu, for whoever controls a token standing on a portal: after
 *  "Ficar", or right after arriving, to go back. It takes the menu's tokens that stand on the same
 *  end; a refusal opens the question with the reason.
 *
 *  Example: `<TokenPortalItem token={token} targetIds={targets()} board={board} interaction={interaction} />` */
export function TokenPortalItem({ token, targetIds, board, interaction }: TokenPortalItemProps) {
  const disconnected = useBoardInteraction(interaction, (state) => state.readOnly);
  const end = useBoard(
    board,
    useShallow((state) => standingEndOf(state, token)),
  );
  if (!end) return null;
  const cross = (): void => {
    const tokenIds = crossersOf(board.getState(), end, targetIds);
    if (tokenIds.length > 0) void interaction.getState().crossPortal({ ...end, tokenIds });
  };
  return (
    <>
      <DropdownMenuItem disabled={disconnected} onSelect={cross}>
        Atravessar portal
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  );
}

function standingEndOf(state: BoardStoreState, token: TokenDto): PortalEnd | null {
  const shown = posedTokenOf(token, state.patrol.poses);
  const end = touchedPortal(shown, state.board?.portals ?? []);
  return end && crossersOf(state, end, [token.id]).length > 0 ? end : null;
}
