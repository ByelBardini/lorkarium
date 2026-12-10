import { BOARD_EVENTS } from '@lorkarium/contracts';
import type { StackMove } from '@lorkarium/game-core';
import type { BoardCommandResult, BoardCommandSender, BoardScope } from './board-command-sender';

/** The order of the pile; answers with the ack, never throws. The new order itself arrives as
 *  `token:restacked`, like everyone else's.
 *
 *  Example: `await commands.restackTokens(scope, [mountId], 'back')` */
export interface TokenStackCommands {
  /** Moves tokens inside their layers (whoever may move each one), all or nothing. */
  restackTokens(
    scope: BoardScope,
    tokenIds: readonly string[],
    move: StackMove,
  ): Promise<BoardCommandResult>;
}

/** `TokenStackCommands` over the board command sender (`token:restack`).
 *
 *  Example: `new RealtimeTokenStackCommands(sender).restackTokens(scope, [kaelId], 'front')` */
export class RealtimeTokenStackCommands implements TokenStackCommands {
  constructor(private readonly sender: BoardCommandSender) {}

  restackTokens(
    scope: BoardScope,
    tokenIds: readonly string[],
    move: StackMove,
  ): Promise<BoardCommandResult> {
    const fields = { tokenIds: [...tokenIds], move };
    return this.sender.send(BOARD_EVENTS.restackTokens, scope, fields);
  }
}
