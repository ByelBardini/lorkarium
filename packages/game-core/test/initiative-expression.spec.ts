import { describe, expect, it } from 'vitest';
import { DiceNotationError } from '../src/dice-notation';
import {
  INITIATIVE_FORMULA_DEFAULT,
  INITIATIVE_FORMULA_MAX_LENGTH,
  INITIATIVE_MODIFIER_MAX_LENGTH,
  initiativeExpressionOf,
  requireInitiativeFormula,
} from '../src/initiative-expression';

function refusalOf(read: () => unknown): DiceNotationError {
  try {
    read();
  } catch (error) {
    if (error instanceof DiceNotationError) return error;
    throw error;
  }
  throw new Error('Expected the initiative expression to be refused, but it was read.');
}

describe('initiative expression constants', () => {
  it('the table formula defaults to 1d20 and both texts cap at 100 characters', () => {
    expect([
      INITIATIVE_FORMULA_DEFAULT,
      INITIATIVE_FORMULA_MAX_LENGTH,
      INITIATIVE_MODIFIER_MAX_LENGTH,
    ]).toEqual(['1d20', 100, 100]);
  });
});

describe('requireInitiativeFormula', () => {
  it('a readable formula comes back trimmed', () => {
    expect(requireInitiativeFormula('  1d20+2 ')).toBe('1d20+2');
  });

  it('a formula of exactly 100 characters is accepted', () => {
    const formula = `1d20${'+1'.repeat(48)}`;
    expect(formula).toHaveLength(100);
    expect(requireInitiativeFormula(formula)).toBe(formula);
  });

  it('a formula of 101 characters is refused citing its length', () => {
    const formula = `1d20${'+1'.repeat(48)}1`;
    expect(refusalOf(() => requireInitiativeFormula(formula)).message).toBe(
      'Initiative formula has 101 characters: expected at most 100.',
    );
  });

  it.each(['', '   '])('the empty formula %j is refused', (formula) => {
    expect(refusalOf(() => requireInitiativeFormula(formula)).message).toContain(
      'Initiative formula',
    );
  });

  it('an unreadable formula is refused with the formula quoted', () => {
    expect(refusalOf(() => requireInitiativeFormula('2d')).message).toMatch(
      /^Initiative formula '2d' is invalid: Expected the number of sides/,
    );
  });

  it.each(['2dF', '1dL8', '1d20+1dF'])('the formula %s with a table die is refused', (formula) => {
    expect(refusalOf(() => requireInitiativeFormula(formula)).message).toBe(
      `Initiative formula '${formula}' uses a table die: expected only numbered dice and numbers.`,
    );
  });
});

describe('initiativeExpressionOf', () => {
  it.each([
    ['1d20', '5+1d6', '1d20+5+1d6'],
    ['1d20', '', '1d20'],
    ['1d20', '   ', '1d20'],
    ['2d6', '-1', '2d6-1'],
    ['1d20', '+3', '1d20+3'],
    [' 1d20 ', ' 5 ', '1d20+5'],
  ])('formula %j with modifier %j rolls %j', (formula, modifier, expected) => {
    expect(initiativeExpressionOf(formula, modifier)).toBe(expected);
  });

  it('the same formula and modifier always give the same expression', () => {
    expect(initiativeExpressionOf('1d20', '5+1d6')).toBe(initiativeExpressionOf('1d20', '5+1d6'));
  });

  it('an unreadable modifier points at the position inside the modifier', () => {
    const refusal = refusalOf(() => initiativeExpressionOf('1d20', '5+d'));
    expect(refusal.message).toMatch(/^Initiative modifier '5\+d' is invalid: /);
    expect(refusal.position).toBe(3);
  });

  it('a modifier with a table die is refused at the die position inside the modifier', () => {
    const refusal = refusalOf(() => initiativeExpressionOf('1d20', '2+1dF'));
    expect(refusal.message).toBe(
      "Initiative modifier '2+1dF' uses a table die: expected only numbered dice and numbers.",
    );
    expect(refusal.position).toBe(2);
  });

  it('a modifier over 100 characters is refused citing its length', () => {
    expect(refusalOf(() => initiativeExpressionOf('1d20', `1${'+1'.repeat(50)}`)).message).toBe(
      'Initiative modifier has 101 characters: expected at most 100.',
    );
  });

  it.each(['', '1dL8'])('the bad table formula %j is refused before the modifier', (formula) => {
    expect(refusalOf(() => initiativeExpressionOf(formula, '5')).message).toMatch(
      /^Initiative formula/,
    );
  });
});
