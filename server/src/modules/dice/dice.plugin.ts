import type { FastifyBaseLogger } from 'fastify';
import type { CommandRateGuard } from '../../realtime/command-rate-guard';
import type { Realtime, RealtimeSocket } from '../../realtime/realtime-server';
import { DiceChoiceService } from './dice-choice.service';
import { createDiceGateway } from './dice.gateway';
import { DiceService, type DiceServiceDeps } from './dice.service';
import { PendingChoicesBo } from './pending-choices.bo';

export type DiceModuleOptions = Omit<DiceServiceDeps, 'choices'> &
  Readonly<{
    realtime: Pick<Realtime, 'reauthenticate'>;
    /** A guard built with `DICE_RATE`, never the board's shared one. */
    rate: CommandRateGuard;
    log: FastifyBaseLogger;
  }>;

export type DiceModule = Readonly<{
  gateway: (socket: RealtimeSocket) => void;
  /** The roll in two steps, for who saves its total before it goes out (the initiative). */
  rolls: Pick<DiceService, 'prepare'>;
}>;

/** Wires the dice module: the roll and the choice of its mixed faces, which share one memory of
 *  the pending choices, and their Socket.IO edge.
 *
 *  Example: `realtime.onConnection(createDiceModule(options).gateway)` */
export function createDiceModule(options: DiceModuleOptions): DiceModule {
  const { realtime, rate, log, ...serviceDeps } = options;
  const { members, publisher, clock } = serviceDeps;
  const choices = new DiceChoiceService({
    members,
    publisher,
    clock,
    pending: new PendingChoicesBo(),
  });
  const dice = new DiceService({ ...serviceDeps, choices });
  return { gateway: createDiceGateway({ dice, choices, rate, realtime, log }), rolls: dice };
}
