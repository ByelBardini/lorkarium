import type {
  CustomDieTallyDto,
  DiceChoicePartsDto,
  DiceChooseCommandDto,
  DiceChosenDto,
  DiceRolledDto,
} from '@lorkarium/contracts';
import type { CustomDieFace, CustomDieTally } from '@lorkarium/game-core';
import type { DiceAudience } from './dice-roll.bo';
import type { ChosenRoll, PendingRoll } from './pending-choices.bo';

/** The roll as the choice keeps it, read from the published event: the copies it carries keep
 *  the faces and symbols as they were rolled, whatever the master edits later.
 *
 *  Example: `pending.hold(toPendingRoll(event, audience), now)` */
export function toPendingRoll(event: DiceRolledDto, audience: DiceAudience): PendingRoll {
  const copies = event.customDice ?? [];
  const faceOf = (die: DiceRolledDto['parts'][number]['dice'][number]): CustomDieFace | null =>
    die.custom ? (copies[die.custom.die]?.faces[die.custom.face] ?? null) : null;
  return {
    rollId: event.rollId,
    campaignId: event.campaignId,
    rollerId: event.rollerId,
    audience,
    parts: event.parts.map((part) => part.dice.map(faceOf)),
    symbols: (event.customSymbols ?? []).map(({ id, name, cancels }) => ({ id, name, cancels })),
    closesAtMs: Date.parse(event.choice?.closesAt ?? event.at),
  };
}

/** The final tally of each part, as the ack and `dice:chosen` carry it.
 *
 *  Example: `toDiceChoicePartsDto(chosen.tallies) // [{ tally: { raw, net, value, pending: 0 } }]` */
export function toDiceChoicePartsDto(tallies: ChosenRoll['tallies']): DiceChoicePartsDto {
  return tallies.map((tally) => ({ tally: tally && toTallyDto(tally) }));
}

/** `dice:chosen`: who chose, the picks and the final tally of each part.
 *
 *  Example: `publisher.chosen(toDiceChosenDto(command, userId, parts, at), chosen.roll.audience)` */
export function toDiceChosenDto(
  command: DiceChooseCommandDto,
  chooserId: string,
  parts: DiceChoicePartsDto,
  at: string,
): DiceChosenDto {
  const { campaignId, rollId, picks } = command;
  return { campaignId, rollId, chooserId, picks, parts, at };
}

function toTallyDto({ raw, net, value, pending }: CustomDieTally): CustomDieTallyDto {
  return { raw: { ...raw }, net: { ...net }, value, pending };
}
