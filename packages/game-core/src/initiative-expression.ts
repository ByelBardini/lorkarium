import {
  DiceNotationError,
  diceTermPositionsOf,
  parseDiceExpression,
  type DiceExpressionTerm,
} from './dice-notation';

/** The table formula of a new campaign: the d20 most systems roll for initiative. */
export const INITIATIVE_FORMULA_DEFAULT = '1d20';
export const INITIATIVE_FORMULA_MAX_LENGTH = 100;
export const INITIATIVE_MODIFIER_MAX_LENGTH = 100;

type InitiativeText = 'formula' | 'modifier';

/** The table's initiative formula, trimmed and checked: readable, only numbered dice and numbers
 *  (a table die rolls symbols, never a total), at most 100 characters.
 *
 *  Example: `requireInitiativeFormula(' 1d20 ')` → `'1d20'`; `requireInitiativeFormula('2dF')` throws */
export function requireInitiativeFormula(formula: string): string {
  const trimmed = formula.trim();
  requireLength('formula', trimmed, INITIATIVE_FORMULA_MAX_LENGTH);
  requireNumberedDice('formula', trimmed, 0);
  return trimmed;
}

/** The expression a player rolls: the table formula plus their modifier, which may hold dice. A
 *  refusal in the modifier carries the position inside the modifier, for the client to point at.
 *
 *  Example: `initiativeExpressionOf('1d20', '5+1d6')` → `'1d20+5+1d6'`; `('2d6', '-1')` → `'2d6-1'` */
export function initiativeExpressionOf(formula: string, modifier: string): string {
  const base = requireInitiativeFormula(formula);
  const extra = modifier.trim();
  if (extra === '') return base;
  requireLength('modifier', extra, INITIATIVE_MODIFIER_MAX_LENGTH);
  const prefix = /^[+-]/.test(extra) ? base : `${base}+`;
  requireNumberedDice('modifier', `${prefix}${extra}`, prefix.length);
  return `${prefix}${extra}`;
}

function requireLength(which: InitiativeText, text: string, max: number): void {
  if (text.length <= max) return;
  throw new DiceNotationError(
    `Initiative ${which} has ${text.length} characters: expected at most ${max}.`,
    max,
  );
}

/** `offset` is where the checked text starts inside `expression`: positions come back relative to it. */
function requireNumberedDice(which: InitiativeText, expression: string, offset: number): void {
  const quoted = expression.slice(offset);
  const terms = readInitiative(which, expression, offset);
  const customIndex = terms.findIndex((term) => term.kind === 'custom');
  if (customIndex === -1) return;
  const position = (diceTermPositionsOf(expression)[customIndex] ?? offset) - offset;
  throw new DiceNotationError(
    `Initiative ${which} '${quoted}' uses a table die: expected only numbered dice and numbers.`,
    Math.max(0, position),
  );
}

function readInitiative(
  which: InitiativeText,
  expression: string,
  offset: number,
): DiceExpressionTerm[] {
  try {
    return parseDiceExpression(expression);
  } catch (error) {
    if (!(error instanceof DiceNotationError)) throw error;
    throw new DiceNotationError(
      `Initiative ${which} '${expression.slice(offset)}' is invalid: ${error.message}`,
      Math.max(0, error.position - offset),
    );
  }
}
