import type {
  CustomDieFaceDto,
  CustomDieSymbolDto,
  CustomDieTallyDto,
  DiceAppearanceDto,
  DiceRollChoiceDto,
  DiceRollCommandDto,
  DiceRolledDto,
  DiceRolledSecretlyDto,
  DiceThrowDto,
  RolledCustomDieDto,
  RolledDieDto,
  RolledPartDto,
} from '@lorkarium/contracts';
import {
  DICE_FRAME_MS,
  customDieTallyOf,
  memberColorOf,
  type DiceRollResult,
  type RolledDie,
  type RolledPart,
} from '@lorkarium/game-core';
import { toCoreSymbol } from '../custom-dice/custom-dice.bo';
import type { ProfileRow } from '../profiles/profiles.dao';
import type {
  DiceCatalogDie,
  DiceCatalogSymbol,
  DiceCustomCatalog,
} from './dice-custom-catalog.port';
import type { DieThrowModel } from './dice-physics.port';
import { DICE_CHOICE_WINDOW_MS } from './dice-roll.bo';

/** The model indices of each die, by part, term and die of the term (`DiceWavesBo.indicesOf`). */
export type DiceModelIndices = readonly (readonly (readonly number[] | undefined)[])[][];

/** Everything a full roll event is built from. */
export type DiceRollOutcome = Readonly<{
  rollId: string;
  rollerId: string;
  /** The roll as asked; the envelope's `actionId` never reaches the event. */
  command: Omit<DiceRollCommandDto, 'actionId'>;
  result: DiceRollResult;
  appearance: DiceAppearanceDto;
  models: readonly DieThrowModel[];
  indices: DiceModelIndices;
  settlesInMs: number;
  at: string;
  /** The table's dice system, read for this roll (`NO_CUSTOM_DICE` without a custom die). */
  catalog: DiceCustomCatalog;
}>;

/** The custom fields of a roll that has custom dice; absent on a roll of common dice only. */
type CustomRollFields = Pick<DiceRolledDto, 'customDice' | 'customSymbols' | 'choice'>;

type ProfileLook = Pick<ProfileRow, 'color' | 'diceTextureId' | 'diceNumberColor'>;

/** How the roller's dice look: the effective profile color (the ping's), the texture and the
 *  number color; an account without a row falls back to its automatic color.
 *
 *  Example: `toDiceAppearanceDto(biaId, profile) // { color: 'rose', textureId: null, numberColor: null }` */
export function toDiceAppearanceDto(
  userId: string,
  profile: ProfileLook | undefined,
): DiceAppearanceDto {
  return {
    color: memberColorOf(userId, profile?.color ?? null),
    textureId: profile?.diceTextureId ?? null,
    numberColor: profile?.diceNumberColor ?? null,
  };
}

/** `dice:rolled`: the parts with their labels, every die (`model` only on the modeled ones), the
 *  recorded throw (`null` without models) and when the result shows. A roll with custom dice also
 *  carries a copy of each die rolled (editing it later never rewrites this roll), the symbols they
 *  give, a tally per part and the choice its mixed faces wait for.
 *
 *  Example: `publisher.rolled(toDiceRolledDto(outcome), audience)` */
export function toDiceRolledDto(outcome: DiceRollOutcome): DiceRolledDto {
  const { command, result } = outcome;
  const copies = rolledCopiesOf(result, outcome.catalog);
  const parts = result.parts.map((part, index) => toRolledPartDto(outcome, part, index, copies));
  return {
    campaignId: command.campaignId,
    rollId: outcome.rollId,
    rollerId: outcome.rollerId,
    visibility: command.visibility,
    label: command.label,
    parts,
    total: result.total,
    appearance: outcome.appearance,
    throw: outcome.models.length === 0 ? null : toDiceThrowDto(command.aspect, outcome.models),
    settlesInMs: outcome.settlesInMs,
    at: outcome.at,
    ...(copies.length === 0 ? {} : toCustomRollFields(outcome, copies, parts)),
  };
}

/** `dice:rolledSecretly`: who rolled and when it shows, nothing of the result (no total, label,
 *  parts nor throw: the final pose would reveal the face).
 *
 *  Example: `publisher.rolledSecretly(toDiceRolledSecretlyDto(event), audience)` */
export function toDiceRolledSecretlyDto(event: DiceRolledDto): DiceRolledSecretlyDto {
  const { campaignId, rollId, rollerId, settlesInMs, at } = event;
  return { campaignId, rollId, rollerId, settlesInMs, at };
}

/** The recorded throw everyone replays: the box aspect, the frame step and each model's frames
 *  (the `value` stays on the server; the event carries it in the parts).
 *
 *  Example: `toDiceThrowDto(16 / 9, physics.throw(request).models).models[0].kind // 'd20'` */
export function toDiceThrowDto(aspect: number, models: readonly DieThrowModel[]): DiceThrowDto {
  return {
    aspect,
    frameMs: DICE_FRAME_MS,
    models: models.map(({ kind, startMs, settleMs, frames }) => ({
      kind,
      startMs,
      settleMs,
      frames: [...frames],
    })),
  };
}

function toRolledPartDto(
  outcome: DiceRollOutcome,
  part: RolledPart,
  index: number,
  copies: readonly DiceCatalogDie[],
): RolledPartDto {
  const terms = outcome.indices[index] ?? [];
  const dice = part.terms.flatMap((term, termIndex) => {
    if (term.kind === 'number') return [];
    return term.dice.map((die, dieIndex) =>
      toRolledDieDto(die, terms[termIndex]?.[dieIndex], copies),
    );
  });
  const label = outcome.command.parts[index]?.label ?? null;
  const tally = tallyOf(part, copies, outcome.catalog.symbols);
  return { label, expression: part.expression, total: part.total, dice, ...(tally && { tally }) };
}

function toRolledDieDto(
  die: RolledDie,
  model: readonly number[] | undefined,
  copies: readonly DiceCatalogDie[],
): RolledDieDto {
  const { sides, value, status, success } = die;
  return {
    sides,
    value,
    status,
    ...(success === undefined ? {} : { success }),
    ...(model === undefined ? {} : { model: [...model] }),
    ...(die.custom === undefined ? {} : { custom: rolledFaceOf(die, copies) }),
  };
}

function rolledFaceOf(die: RolledDie, copies: readonly DiceCatalogDie[]): RolledDieDto['custom'] {
  const index = copies.findIndex((copy) => copy.code === die.custom);
  return { die: index, face: die.face ?? die.value - 1 };
}

// Each table die once, in the order its first die was thrown.
function rolledCopiesOf(result: DiceRollResult, catalog: DiceCustomCatalog): DiceCatalogDie[] {
  const codes = result.parts.flatMap((part) => part.dice.flatMap((die) => die.custom ?? []));
  return [...new Set(codes)].map((code) => {
    const die = catalog.dice.find((candidate) => candidate.code === code);
    if (die) return die;
    const known = catalog.dice.map((candidate) => candidate.code).join(', ');
    throw new RangeError(
      `Rolled custom die '${code}' is not in the catalog: expected one of ${known}.`,
    );
  });
}

function tallyOf(
  part: RolledPart,
  copies: readonly DiceCatalogDie[],
  symbols: readonly DiceCatalogSymbol[],
): CustomDieTallyDto | null {
  const dice = part.dice.filter((die) => die.custom !== undefined);
  if (dice.length === 0) return null;
  const rolled = dice.map((die) => ({ face: copiedFaceOf(die, copies) }));
  const { raw, net, value, pending } = customDieTallyOf(
    rolled,
    symbols.map(toCoreSymbol),
    rolled.map(() => null),
  );
  return { raw: { ...raw }, net: { ...net }, value, pending };
}

function copiedFaceOf(die: RolledDie, copies: readonly DiceCatalogDie[]): CustomDieFaceDto {
  const face = copies.find((copy) => copy.code === die.custom)?.faces[die.face ?? -1];
  if (face) return face;
  throw new RangeError(
    `Custom die '${die.custom}' face ${die.face} is missing: expected one of its faces.`,
  );
}

function toCustomRollFields(
  outcome: DiceRollOutcome,
  copies: readonly DiceCatalogDie[],
  parts: readonly RolledPartDto[],
): CustomRollFields {
  return {
    customDice: copies.map(toRolledCustomDieDto),
    customSymbols: symbolsGivenBy(copies, outcome.catalog.symbols),
    choice: choiceOf(parts, outcome.at),
  };
}

function toRolledCustomDieDto(die: DiceCatalogDie): RolledCustomDieDto {
  return { code: die.code, name: die.name, shape: die.shape, faces: [...die.faces] };
}

// Only the symbols some face of the copies gives: the rest of the list means nothing to the roll.
function symbolsGivenBy(
  copies: readonly DiceCatalogDie[],
  symbols: readonly DiceCatalogSymbol[],
): CustomDieSymbolDto[] {
  const given = new Set(
    copies
      .flatMap((copy) =>
        copy.faces.flatMap((face) => face.options.flatMap((option) => option.symbols)),
      )
      .map((count) => count.symbolId),
  );
  return symbols
    .filter((symbol) => given.has(symbol.id))
    .map(({ id, name, color, cancelsSymbolId }) => ({ id, name, color, cancels: cancelsSymbolId }));
}

function choiceOf(parts: readonly RolledPartDto[], at: string): DiceRollChoiceDto | null {
  const pending = parts.some((part) => (part.tally?.pending ?? 0) > 0);
  if (!pending) return null;
  return {
    pending: true,
    closesAt: new Date(Date.parse(at) + DICE_CHOICE_WINDOW_MS).toISOString(),
  };
}
