import { z } from 'zod';
import { realtimeAckFailureDto } from '../http/realtime-ack.dto';
import { customDieTallyDto, DICE_ROLL_PARTS_MAX } from './dice.dto';

/** Picks one `dice:choose` carries at most: one per mixed die of the roll. */
export const DICE_CHOICE_PICKS_MAX = 100;

/** The refusals proper to the choice (besides `FORBIDDEN` and `INVALID_BODY`): the window
 *  closed (5 min, or the roller's next roll at the table), or the roll was already chosen. */
export const DICE_CHOICE_ERROR_CODES = {
  expired: 'ROLL_CHOICE_EXPIRED',
  alreadyChosen: 'ROLL_ALREADY_CHOSEN',
} as const;

/** The option picked for one mixed die: `part` of the roll, `die` in the part's dice (throw
 *  order, as `rolledPartDto.dice`), `option` 0 or 1 of its face. */
export const diceChoicePickDto = z.strictObject({
  part: z
    .number()
    .int()
    .nonnegative()
    .max(DICE_ROLL_PARTS_MAX - 1),
  die: z.number().int().nonnegative(),
  option: z.union([z.literal(0), z.literal(1)]),
});
export type DiceChoicePickDto = z.infer<typeof diceChoicePickDto>;

function refineUniquePicks(picks: readonly DiceChoicePickDto[], context: z.RefinementCtx): void {
  const seen = new Set<string>();
  for (const pick of picks) {
    const key = `${pick.part}:${pick.die}`;
    if (!seen.has(key)) {
      seen.add(key);
      continue;
    }
    context.addIssue({
      code: 'custom',
      message: `pick of part ${pick.part} die ${pick.die} repeats; expected one pick per die`,
    });
    return;
  }
}

/** Every mixed pick of one roll, at once. Whether they cover every mixed face is the server's. */
export const diceChoicePicksDto = z
  .array(diceChoicePickDto)
  .min(1)
  .max(DICE_CHOICE_PICKS_MAX)
  .superRefine(refineUniquePicks);

/** `dice:choose`: who chooses comes from the connection, never from here (§7.3); only the roller
 *  or a master, once.
 *
 *  Example: `diceChooseCommandDto.parse({ actionId, campaignId, rollId, picks: [{ part: 0, die: 1, option: 0 }] })` */
export const diceChooseCommandDto = z.strictObject({
  actionId: z.uuid(),
  campaignId: z.uuid(),
  rollId: z.uuid(),
  picks: diceChoicePicksDto,
});
export type DiceChooseCommandDto = z.infer<typeof diceChooseCommandDto>;
export type DiceChooseCommandInput = z.input<typeof diceChooseCommandDto>;

/** The final tally of each part of the roll, in order; `null` on a part without custom dice. */
export const diceChoicePartsDto = z
  .array(z.strictObject({ tally: customDieTallyDto.nullable() }))
  .min(1)
  .max(DICE_ROLL_PARTS_MAX);
export type DiceChoicePartsDto = z.infer<typeof diceChoicePartsDto>;

/** Answer to `dice:choose`: the final tally of each part, or the API error
 *  (`DICE_CHOICE_ERROR_CODES`, `FORBIDDEN`, `INVALID_BODY`).
 *
 *  Example: `diceChooseAckDto.parse(answer).ok` */
export const diceChooseAckDto = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), parts: diceChoicePartsDto }),
  realtimeAckFailureDto,
]);
export type DiceChooseAckDto = z.infer<typeof diceChooseAckDto>;

/** `dice:chosen`: to the same audience as the `dice:rolled` of that roll.
 *
 *  Example: `diceChosenDto.parse({ campaignId, rollId, chooserId, picks, parts, at })` */
export const diceChosenDto = z.strictObject({
  campaignId: z.uuid(),
  rollId: z.uuid(),
  chooserId: z.uuid(),
  picks: diceChoicePicksDto,
  parts: diceChoicePartsDto,
  at: z.iso.datetime(),
});
export type DiceChosenDto = z.infer<typeof diceChosenDto>;
