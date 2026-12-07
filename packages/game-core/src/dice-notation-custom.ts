import { CUSTOM_DIE_LIMITS, customDieFaceCountOf, type CustomDieDefinition } from './custom-die';
import { DiceNotationError, type DiceSign } from './dice-notation';

/** `NdCÓDIGO`: dice of the table's own (`4dF`, `2dL8`). Always added: a custom die takes no
 *  sign, modifier, explosion or reroll. `code` keeps the case it was written in. */
export interface CustomDiceTerm {
  readonly kind: 'custom';
  readonly sign: 1;
  readonly count: number;
  readonly code: string;
}

/** The table die behind a code, or `null` when the table has none. */
export type CustomDieResolver = (code: string) => CustomDieDefinition | null;

/** Where the custom term was read and where reading stopped. */
export interface CustomTermRead {
  readonly term: CustomDiceTerm;
  readonly end: number;
}

const CODE_RUN = /^[a-z][a-z0-9]*/i;
// The letter modifiers (k, d, r) are swallowed by the code; only these can follow it.
const MODIFIER_CHARS = new Set(['!', '>', '<', '=']);

/** Whether the character right after a die's `d` starts a custom code (a letter). */
export function startsCustomCode(char: string): boolean {
  return /^[a-z]$/i.test(char);
}

/**
 * Reads the code that starts at `at` (right after the `d`) of a term that began at `start`.
 * The code takes every letter and digit; an unknown one is refused by the roll, not here.
 *
 * Example: readCustomDiceTerm('4dF', 2, 1, 4, 0) // { term: { kind: 'custom', sign: 1, count: 4, code: 'F' }, end: 3 }
 */
export function readCustomDiceTerm(
  source: string,
  at: number,
  sign: DiceSign,
  count: number,
  start: number,
): CustomTermRead {
  const code = CODE_RUN.exec(source.slice(at))?.[0] ?? '';
  checkCodeLength(code, at);
  if (sign === -1) {
    throw new DiceNotationError(
      `Custom die '${code}' at position ${start} cannot be subtracted: expected a plus sign.`,
      start,
    );
  }
  const end = at + code.length;
  checkNoModifier(source, code, end);
  return { term: { kind: 'custom', sign, count, code }, end };
}

function checkCodeLength(code: string, at: number): void {
  if (code.length <= CUSTOM_DIE_LIMITS.codeMaxLength) return;
  throw new DiceNotationError(
    `Custom die code '${code}' at position ${at} has ${code.length} characters: expected at most ${CUSTOM_DIE_LIMITS.codeMaxLength}.`,
    at,
  );
}

function checkNoModifier(source: string, code: string, at: number): void {
  const next = source.charAt(at);
  if (!MODIFIER_CHARS.has(next)) return;
  throw new DiceNotationError(
    `Custom die '${code}' takes no modifier at position ${at}: expected '+', '-' or the end; got '${next}'.`,
    at,
  );
}

/**
 * Writes a custom term back: the count, a `d` and the code as it was written.
 *
 * Example: customDiceTermText({ kind: 'custom', sign: 1, count: 4, code: 'F' }) // '4dF'
 */
export function customDiceTermText(term: CustomDiceTerm): string {
  return `${term.count}d${term.code}`;
}

/**
 * A resolver over the table's dice: the code matches ignoring case, as the table keeps it unique.
 *
 * Example: customDieResolverOf([lorkD8])('l8') // lorkD8
 */
export function customDieResolverOf(dice: readonly CustomDieDefinition[]): CustomDieResolver {
  const byCode = new Map(dice.map((die) => [die.code.toLowerCase(), die]));
  return (code) => byCode.get(code.toLowerCase()) ?? null;
}

/**
 * The table die of a code, checked against its shape: the roll throws that shape's faces.
 * An unknown code (or no resolver) is the notation error of the part, at the term position.
 *
 * Example: resolveCustomDie('F', resolver, { part: 0, expression: '4dF', position: 0 }) // the Fate die
 */
export function resolveCustomDie(
  code: string,
  resolve: CustomDieResolver | undefined,
  where: { readonly part: number; readonly expression: string; readonly position: number },
): CustomDieDefinition {
  const die = resolve?.(code) ?? null;
  if (die === null) {
    throw new DiceNotationError(
      `Dice part ${where.part} ('${where.expression}'): Custom die '${code}' does not exist at this table (term at position ${where.position}).`,
      where.position,
      where.part,
    );
  }
  const faces = customDieFaceCountOf(die.shape);
  if (die.faces.length === faces) return die;
  throw new RangeError(
    `Custom die ${die.code} has ${die.faces.length} faces: expected ${faces} for ${die.shape}.`,
  );
}
