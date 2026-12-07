import type { DiceChoicePartsDto, DiceChooseCommandDto, DiceRolledDto } from '@lorkarium/contracts';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import { memberAccessOf } from '../campaigns/member-access';
import { toDiceChoicePartsDto, toDiceChosenDto, toPendingRoll } from './dice-choice.mapper';
import type { DicePublisherPort } from './dice-publisher.port';
import type { DiceAudience } from './dice-roll.bo';
import type { PendingChoicesBo } from './pending-choices.bo';

export type DiceChoiceServiceDeps = Readonly<{
  members: MembershipReader;
  publisher: DicePublisherPort;
  clock: ClockPort;
  /** One memory for the whole server, shared with the roll that holds the choices. */
  pending: PendingChoicesBo;
}>;

/** What the chooser hears back in the ack: the final tally of each part. */
export type DiceChoiceOutcome = Readonly<{ parts: DiceChoicePartsDto }>;

/** The mixed faces of a roll: held when the roll goes out, chosen once by the roller or a master
 *  within 5 min. Ephemeral like the roll: nothing is written, so it runs outside the table queue. */
export class DiceChoiceService {
  constructor(private readonly deps: DiceChoiceServiceDeps) {}

  /** Keeps the roll's mixed faces open and closes the roller's previous choice at the table.
   *
   *  Example: `choices.hold(event, audienceOf(command.visibility, userId, isMaster))` */
  hold(event: DiceRolledDto, audience: DiceAudience): void {
    this.deps.pending.hold(toPendingRoll(event, audience), this.deps.clock.now().getTime());
  }

  /** Resolves every mixed face of the roll at once and sends `dice:chosen` to the same audience
   *  as its `dice:rolled` (a secret roll stays with the masters and the roller).
   *
   *  Example: `const { parts } = await choices.choose(user.id, command)` */
  async choose(userId: string, command: DiceChooseCommandDto): Promise<DiceChoiceOutcome> {
    const access = await memberAccessOf(this.deps.members, command.campaignId, userId);
    const now = this.deps.clock.now();
    const chosen = this.deps.pending.choose(
      { ...command, chooserId: userId, chooserIsMaster: access.isMaster() },
      now.getTime(),
    );
    const parts = toDiceChoicePartsDto(chosen.tallies);
    const event = toDiceChosenDto(command, userId, parts, now.toISOString());
    this.deps.publisher.chosen(event, chosen.roll.audience);
    return { parts };
  }
}
