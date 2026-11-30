import { BOARD_EVENTS, exploreAckDto, type ExploredRunDto } from '@lorkarium/contracts';
import {
  ackFailureOf,
  type BoardCommandFailure,
  type BoardCommandSender,
  type BoardScope,
} from './board-command-sender';

/** The answer to a fog command: the union and the reset are idempotent, so no version. */
export type FogCommandResult =
  Readonly<{ ok: true }> | Readonly<{ ok: false; failure: BoardCommandFailure }>;

/** The explored fog of an open table; each answers with its ack, never throws. The memory itself
 *  arrives as `fog:explored` / `fog:explorationReset`, like everyone else's.
 *
 *  Example: `await commands.explore(scope, [[0, 0, 4]])` */
export interface FogCommands {
  /** The runs this player's tokens see now and the server does not have yet; who explores is
   *  the connection's, never sent. */
  explore(scope: BoardScope, runs: readonly ExploredRunDto[]): Promise<FogCommandResult>;
  /** The master erases one player's memory of the grid, or everyone's (`null`). */
  resetExplored(scope: BoardScope, userId: string | null): Promise<FogCommandResult>;
}

/** `FogCommands` over the board command sender (the same transport as the table session).
 *
 *  Example: `new RealtimeFogCommands(sender).resetExplored(scope, null)` */
export class RealtimeFogCommands implements FogCommands {
  constructor(private readonly sender: BoardCommandSender) {}

  explore(scope: BoardScope, runs: readonly ExploredRunDto[]): Promise<FogCommandResult> {
    return this.unversioned(BOARD_EVENTS.explore, scope, { runs: [...runs] });
  }

  resetExplored(scope: BoardScope, userId: string | null): Promise<FogCommandResult> {
    return this.unversioned(BOARD_EVENTS.resetExplored, scope, { userId });
  }

  private async unversioned(
    event: string,
    scope: BoardScope,
    fields: object,
  ): Promise<FogCommandResult> {
    const answer = await this.sender.ask(event, scope, fields);
    if (!answer.answered) return { ok: false, failure: 'offline' };
    const parsed = exploreAckDto.safeParse(answer.ack);
    if (!parsed.success) return { ok: false, failure: 'unexpected' };
    if (parsed.data.ok) return { ok: true };
    return { ok: false, failure: ackFailureOf(parsed.data.error) };
  }
}
