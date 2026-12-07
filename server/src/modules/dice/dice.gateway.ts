import { DICE_EVENTS, diceChooseCommandDto, diceRollCommandDto } from '@lorkarium/contracts';
import type { CommandRateGuard } from '../../realtime/command-rate-guard';
import type { RealtimeSocket } from '../../realtime/realtime-server';
import { onCommand, type CommandEdgeDeps } from '../board/board-command-edge';
import type { DiceChoiceService } from './dice-choice.service';
import type { DiceService } from './dice.service';

export type DiceGatewayDeps = CommandEdgeDeps &
  Readonly<{
    dice: Pick<DiceService, 'roll'>;
    choices: Pick<DiceChoiceService, 'choose'>;
    /** The dice bucket (`DICE_RATE`), apart from the board's: a roll costs physics CPU. */
    rate: CommandRateGuard;
  }>;

/** Socket.IO edge of the dice: validates `dice:roll` and `dice:choose`, re-reads the session,
 *  requires the table open on this connection and acts as the session's user, outside the table's
 *  queue (nothing is written); both drain the dice bucket. The roll's ack carries the `rollId` and
 *  the result, the choice's the final tally; the events go out by the publisher.
 *
 *  Example: `realtime.onConnection(createDiceGateway({ dice, choices, rate, realtime, log }))` */
export function createDiceGateway(deps: DiceGatewayDeps): (socket: RealtimeSocket) => void {
  const { rate } = deps;
  return (socket) => {
    socket.on(
      DICE_EVENTS.roll,
      onCommand(
        { deps, rate, socket, event: DICE_EVENTS.roll },
        diceRollCommandDto,
        async (userId, command) => {
          const outcome = await deps.dice.roll(userId, command);
          return { ok: true, ...outcome } as const;
        },
      ),
    );
    socket.on(
      DICE_EVENTS.choose,
      onCommand(
        { deps, rate, socket, event: DICE_EVENTS.choose },
        diceChooseCommandDto,
        async (userId, command) => {
          const outcome = await deps.choices.choose(userId, command);
          return { ok: true, ...outcome } as const;
        },
      ),
    );
  };
}
