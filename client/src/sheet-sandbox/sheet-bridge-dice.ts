import {
  DICE_ROLL_LABEL_MAX_LENGTH,
  type RolledCustomDieDto,
  type SheetFrameRolledDieDto,
  type SheetFrameRollDto,
  type SheetFrameRequestDto,
} from '@lorkarium/contracts';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { DiceCommands, DiceRollFailure, DiceRollOutcome } from '@/services/dice-commands';
import { refusedWith, type SheetBridgeAnswer } from './sheet-bridge-answer';

type RolledPart = DiceRollOutcome['parts'][number];
type RolledDie = RolledPart['dice'][number];

/** The roll as the sheet's author reads it: its id (for `dice.choose`), the one part the sheet
 *  rolled, without the 3D model indices; a custom die shows its face and code, the part its tally.
 *
 *  Example: `sheetRollOf(outcome) // { rollId, expression: '1d20+5', total: 22, dice: [{ sides: 20, value: 17, status: 'kept' }] }` */
export function sheetRollOf(outcome: DiceRollOutcome): SheetFrameRollDto {
  const [part] = outcome.parts;
  if (!part) throw new Error(`roll ${outcome.rollId} has no part; expected the sheet's one`);
  return { rollId: outcome.rollId, ...framePartOf(part, outcome.customDice ?? []) };
}

/** One rolled part as the frame reads it: expression, total, dice and, with custom dice, the
 *  tally; `copies` are the roll's copies of its custom dice.
 *
 *  Example: `framePartOf(outcome.parts[0], outcome.customDice ?? []) // { expression, total, dice, tally }` */
export function framePartOf(
  part: RolledPart,
  copies: readonly RolledCustomDieDto[],
): Omit<SheetFrameRollDto, 'rollId'> {
  const { expression, total, tally } = part;
  const dice = frameDiceOf(part.dice, copies);
  return tally === undefined ? { expression, total, dice } : { expression, total, dice, tally };
}

/** A part's dice as the frame reads them: without the 3D model indices; a custom die names its
 *  code and carries the face that came up (no image).
 *
 *  Example: `frameDiceOf(part.dice, []) // [{ sides: 20, value: 17, status: 'kept' }]` */
export function frameDiceOf(
  dice: readonly RolledDie[],
  copies: readonly RolledCustomDieDto[] = [],
): SheetFrameRolledDieDto[] {
  return dice.map((die) => {
    const { sides, value, status, success } = die;
    const counted =
      success === undefined ? { sides, value, status } : { sides, value, status, success };
    return die.custom ? { ...counted, ...customFaceOf(die.custom, copies) } : counted;
  });
}

function customFaceOf(
  rolled: NonNullable<RolledDie['custom']>,
  copies: readonly RolledCustomDieDto[],
): Pick<SheetFrameRolledDieDto, 'custom' | 'face'> {
  const copy = copies[rolled.die];
  const face = copy?.faces[rolled.face];
  if (!copy || !face) {
    throw new Error(
      `custom die ${rolled.die} face ${rolled.face} has no copy in the roll; expected one of ${copies.length} copies`,
    );
  }
  return { custom: copy.code, face: { label: face.label, options: face.options } };
}

/** A refused `dice:roll` as the frame's error: the notation keeps the server's message.
 *
 *  Example: `diceRefusalOf('dice.roll', { kind: 'offline' }) // { ok: false, code: 'OFFLINE', … }` */
export function diceRefusalOf(request: string, failure: DiceRollFailure): SheetBridgeAnswer {
  if (failure.kind === 'invalid_expression') {
    return refusedWith('INVALID_DICE_EXPRESSION', failure.message);
  }
  return refusedWith(failure.kind.toUpperCase(), `${request} refused with ${failure.kind}`);
}

/** Waits until the dice of a roll stand still, so the sheet never shows a number before the
 *  table sees it land.
 *
 *  Example: `await diceSettled(clock, outcome.settlesInMs)` */
export function diceSettled(clock: InteractionClock, settlesInMs: number): Promise<void> {
  return new Promise((resolve) => {
    clock.after(settlesInMs, resolve);
  });
}

/** Where a sheet's `dice.roll` goes: the table, the dice, the clock the dice settle on and the
 *  roller's window (the physics box). */
export type SheetRollTarget = Readonly<{
  campaignId: string;
  dice: Pick<DiceCommands, 'roll'>;
  clock: InteractionClock;
  diceAspect: () => number;
}>;

/** Rolls the sheet's one part under its label and answers once the dice settle.
 *
 *  Example: `await rollForSheet(target, request, 'Ataque')` */
export async function rollForSheet(
  target: SheetRollTarget,
  request: Extract<SheetFrameRequestDto, { type: 'dice.roll' }>,
  label: string,
): Promise<SheetBridgeAnswer> {
  const { campaignId, dice, clock, diceAspect } = target;
  const parts = [{ label: null, expression: request.expression }];
  const { visibility } = request;
  const result = await dice.roll(campaignId, { label, parts, visibility, aspect: diceAspect() });
  if (!result.ok) return diceRefusalOf('dice.roll', result.failure);
  await diceSettled(clock, result.settlesInMs);
  return { ok: true, value: sheetRollOf(result) };
}

/** The label of a roll (or tray piece) from the sheet, cut to what `dice:roll` takes: the
 *  sheet's own label alone, the template name only when the sheet gave none. The history
 *  already says who rolled; "<template> · " in front only buried the label.
 *
 *  Example: `sheetRollLabelOf('Ficha Tormenta', 'Ataque') // 'Ataque'` */
export function sheetRollLabelOf(templateName: string, label: string | null | undefined): string {
  const own = label?.trim();
  const full = own ? own : templateName;
  if (full.length <= DICE_ROLL_LABEL_MAX_LENGTH) return full;
  return `${full.slice(0, DICE_ROLL_LABEL_MAX_LENGTH - 1).trimEnd()}…`;
}

/** The dice requests the frame may send whatever its edit rights. */
export type SheetDiceRequest = Extract<
  SheetFrameRequestDto,
  { type: 'dice.roll' | 'dice.choose' | 'dice.custom.list' }
>;

/** Whether a frame request rolls, chooses or reads the dice.
 *
 *  Example: `if (isSheetDiceRequest(request)) return diceAnswerOf(bridge, request)` */
export function isSheetDiceRequest(request: SheetFrameRequestDto): request is SheetDiceRequest {
  return ['dice.roll', 'dice.choose', 'dice.custom.list'].includes(request.type);
}
