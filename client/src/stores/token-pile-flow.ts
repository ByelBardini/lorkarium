import type { TokenLayerDto } from '@lorkarium/contracts';
import type { StackMove } from '@lorkarium/game-core';
import type { BoardInteractionStore } from './board-interaction-store';

/** Where tokens sit in the pile: their layer, and their order inside it. Neither goes on the undo
 *  stack: the way back is the opposite command. */
export type TokenPileActions = Readonly<{
  setTokensLayer: (tokenIds: readonly string[], layer: TokenLayerDto) => Promise<void>;
  /** `announce` goes to the status line once the move is confirmed. */
  restackTokens: (tokenIds: readonly string[], move: StackMove, announce?: string) => Promise<void>;
}>;

/** The actions over the store's `command`: nothing is sent while read only, and a refusal goes to
 *  the status line.
 *
 *  Example: `...tokenPileActionsOf(get)` */
export function tokenPileActionsOf(
  get: () => Pick<BoardInteractionStore, 'command' | 'say'>,
): TokenPileActions {
  const send = async (
    run: Parameters<BoardInteractionStore['command']>[0],
    announce?: string,
  ): Promise<void> => {
    const confirmed = await get().command(run);
    if (confirmed && announce) get().say(announce);
  };
  return {
    setTokensLayer: (tokenIds, layer) =>
      send((commands, scope) => commands.setTokenLayer(scope, tokenIds, layer)),
    restackTokens: (tokenIds, move, announce) =>
      send((commands, scope) => commands.restackTokens(scope, tokenIds, move), announce),
  };
}
