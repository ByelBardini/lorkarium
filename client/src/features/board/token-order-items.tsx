import type { BoardStateDto, TokenDto } from '@lorkarium/contracts';
import { restackedTokens, type StackMove } from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { seenTokensOf } from '@/lib/board-sight';
import { posedTokenOf } from '@/lib/patrol-poses';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { ORDER_GROUP_TITLE, STACK_MOVE_LABEL } from './board-messages';
import { useTablePlayers } from './table-players';
import { useTableSightOutlines } from './table-sight-outlines';
import { sightNowOf } from './use-board-sight';

export type TokenOrderItemsProps = Readonly<{
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  /** The ids the menu acts on. */
  targetIds: readonly string[];
}>;

const ITEMS: readonly Readonly<{ move: StackMove; keyName: string }>[] = [
  { move: 'front', keyName: 'Home' },
  { move: 'up', keyName: 'PgUp' },
  { move: 'down', keyName: 'PgDn' },
  { move: 'back', keyName: 'End' },
];

/** The token menu's "Ordem ▸": which token is over which. Shown to the master, and to a player
 *  whose targets are all theirs and on the Tokens layer. "Subir" and "Descer" are disabled when
 *  no token this viewer sees is there to pass.
 *
 *  Example: `<TokenOrderItems board={board} interaction={interaction} targetIds={targets()} />` */
export function TokenOrderItems(props: TokenOrderItemsProps): React.JSX.Element | null {
  const { board, interaction, targetIds } = props;
  const state = useBoard(board, (current) => current.board);
  const poses = useBoard(board, (current) => current.patrol.poses);
  const players = useTablePlayers();
  const outlines = useTableSightOutlines();
  if (!state || !mayRestack(state, targetIds)) return null;
  const sight = sightNowOf(board.getState(), interaction.getState(), players, outlines);
  const seen = seenTokensOf(state, sight).map((token) => posedTokenOf(token, poses));
  const ids = targetIds.filter((id) => seen.some((token) => token.id === id));
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{ORDER_GROUP_TITLE}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-60">
        {ITEMS.map(({ move, keyName }) => (
          <DropdownMenuItem
            key={move}
            disabled={passesNothing(seen, ids, move)}
            onSelect={() => void interaction.getState().restackTokens(targetIds, move)}
          >
            {STACK_MOVE_LABEL[move]}
            <DropdownMenuShortcut>{keyName}</DropdownMenuShortcut>
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

// Whoever may move every target (the server's rule): a player only on the Tokens layer.
function mayRestack(state: BoardStateDto, targetIds: readonly string[]): boolean {
  const { role } = state.viewer;
  if (role === 'spectator') return false;
  const targets = state.tokens.filter(({ id }) => targetIds.includes(id));
  return targets.every(
    ({ canControl, layer }) => canControl && (role === 'master' || layer === 'tokens'),
  );
}

// "Front" and "back" are always offered; one level needs someone overlapping to pass.
function passesNothing(
  seen: readonly TokenDto[],
  ids: readonly string[],
  move: StackMove,
): boolean {
  if (move === 'front' || move === 'back') return false;
  return restackedTokens(seen, ids, move).length === 0;
}
