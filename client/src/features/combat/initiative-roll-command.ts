import type { InitiativeRollDto } from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import { initiativeRollFailureMessage } from '@/features/board/board-messages';
import type { BoardCommandResult, BoardScope } from '@/services/board-command-sender';
import type { TableBoardCommands } from '@/services/table-board-commands';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';

/** What came back when nothing was sent (read only, reconnecting). */
const NOT_SENT: BoardCommandResult = { ok: false, failure: 'offline' };

/** Sends a board command through the interaction store (read only sends nothing, a refusal also
 *  reaches the status line) and answers the result, for a refusal shown next to the control.
 *
 *  Example: `const result = await sendForAnswer(interaction, (c, scope) => c.beginRounds(scope))` */
export async function sendForAnswer(
  interaction: StoreApi<BoardInteractionStore>,
  run: (commands: TableBoardCommands, scope: BoardScope) => Promise<BoardCommandResult>,
): Promise<BoardCommandResult> {
  let answer = NOT_SENT;
  await interaction.getState().command(async (commands, scope) => {
    answer = await run(commands, scope);
    return answer;
  });
  return answer;
}

/** `combat:rollInitiative` for one entry, answered as the button reads it: `null` once confirmed,
 *  otherwise why it did not pass.
 *
 *  Example: `await rollOneInitiative(interaction, { combatantId, modifier: '5+1d6' })` */
export async function rollOneInitiative(
  interaction: StoreApi<BoardInteractionStore>,
  roll: InitiativeRollDto,
): Promise<string | null> {
  const result = await sendForAnswer(interaction, (c, scope) => c.rollInitiative(scope, [roll]));
  if (result.ok) return null;
  return initiativeRollFailureMessage(result.failure, result.retryAfterSeconds);
}
