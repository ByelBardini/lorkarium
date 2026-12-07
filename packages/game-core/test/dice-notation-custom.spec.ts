import { describe, expect, it } from 'vitest';
import { parseDiceParts } from '../src/dice-advantage';
import { customDieResolverOf } from '../src/dice-notation-custom';
import {
  DiceNotationError,
  diceTermPositionsOf,
  formatDiceExpression,
  parseDiceExpression,
} from '../src/dice-notation';
import { LORK_D8 } from './support/custom-die-fixtures';

function notationErrorOf(text: string): DiceNotationError {
  try {
    parseDiceExpression(text);
  } catch (error) {
    if (error instanceof DiceNotationError) return error;
    throw error;
  }
  throw new Error(`Expected '${text}' to be refused, but it was read.`);
}

describe('parseDiceExpression: custom dice', () => {
  it('4dF reads as four dice of the code F', () => {
    expect(parseDiceExpression('4dF')).toEqual([{ kind: 'custom', sign: 1, count: 4, code: 'F' }]);
  });

  it('a code without a count is one die', () => {
    expect(parseDiceExpression('dl8')).toEqual([{ kind: 'custom', sign: 1, count: 1, code: 'l8' }]);
  });

  it('custom dice, plain dice and numbers mix in the order written', () => {
    expect(parseDiceExpression('2dL8+1d6+2')).toEqual([
      { kind: 'custom', sign: 1, count: 2, code: 'L8' },
      { kind: 'dice', sign: 1, count: 1, sides: 6 },
      { kind: 'number', sign: 1, value: 2 },
    ]);
  });

  it('the code keeps the case it was written in', () => {
    expect(parseDiceExpression('2dl8')).toEqual([
      { kind: 'custom', sign: 1, count: 2, code: 'l8' },
    ]);
    expect(parseDiceExpression(' + 2DL8 ')).toEqual([
      { kind: 'custom', sign: 1, count: 2, code: 'L8' },
    ]);
  });

  // The code swallows letters and digits: an unknown code is refused by the roll, not here.
  it('letters after the code belong to the code', () => {
    expect(parseDiceExpression('2dFkh1')).toEqual([
      { kind: 'custom', sign: 1, count: 2, code: 'Fkh1' },
    ]);
  });

  it('dh and dl after the sides of a plain die stay a drop modifier', () => {
    expect(parseDiceExpression('4d6dl1')).toEqual([
      { kind: 'dice', sign: 1, count: 4, sides: 6, drop: { which: 'lowest', count: 1 } },
    ]);
  });

  it.each([
    ['-1dF', 1, "Custom die 'F' at position 1 cannot be subtracted: expected a plus sign."],
    ['1d6 - dF', 6, "Custom die 'F' at position 6 cannot be subtracted: expected a plus sign."],
    [
      '2dABCDEFGHI',
      2,
      "Custom die code 'ABCDEFGHI' at position 2 has 9 characters: expected at most 8.",
    ],
    [
      '4dF!',
      3,
      "Custom die 'F' takes no modifier at position 3: expected '+', '-' or the end; got '!'.",
    ],
    [
      '4dF>=2',
      3,
      "Custom die 'F' takes no modifier at position 3: expected '+', '-' or the end; got '>'.",
    ],
    ['0dF', 0, 'Dice count 0 at position 0 is invalid: expected 1 to 1000.'],
    ['2d', 2, 'Expected the number of sides at position 2; got the end of the expression.'],
  ])('%j is refused at position %i citing what was expected', (text, position, message) => {
    const error = notationErrorOf(text);
    expect(error.message).toBe(message);
    expect(error.position).toBe(position);
  });

  it('a code of exactly 8 characters is read', () => {
    expect(parseDiceExpression('dABCDEFGH')).toEqual([
      { kind: 'custom', sign: 1, count: 1, code: 'ABCDEFGH' },
    ]);
  });
});

describe('formatDiceExpression: custom dice', () => {
  it('writes the count, a d and the code as it was written', () => {
    expect(formatDiceExpression(parseDiceExpression(' dF + 2dL8 '))).toBe('1dF+2dL8');
  });

  it.each(['4dF', '2dL8+1d6+2', '1d20+dl8-3'])('%s reads back to the same terms', (text) => {
    const terms = parseDiceExpression(text);
    expect(parseDiceExpression(formatDiceExpression(terms))).toEqual(terms);
  });
});

describe('diceTermPositionsOf', () => {
  it('points at where each term starts, after its sign and spaces', () => {
    expect(diceTermPositionsOf('1d6 + 2dX-3')).toEqual([0, 6, 10]);
    expect(diceTermPositionsOf(' + dF')).toEqual([3]);
  });
});

describe('parseDiceParts: custom dice', () => {
  it('custom dice count toward the 1000 dice of the roll', () => {
    expect(parseDiceParts(['600dF', '400d6'])).toHaveLength(2);
    expect(() => parseDiceParts(['600dF', '401d6'])).toThrow(
      'Dice roll has 1001 dice: expected at most 1000.',
    );
  });
});

describe('customDieResolverOf', () => {
  const fate = { code: 'F', shape: 'd6' as const, faces: [] };

  it('finds a die by its code ignoring case', () => {
    const resolve = customDieResolverOf([fate, LORK_D8]);
    expect(resolve('l8')).toBe(LORK_D8);
    expect(resolve('F')).toBe(fate);
  });

  it('an unknown code resolves to null', () => {
    expect(customDieResolverOf([LORK_D8])('L6')).toBeNull();
  });
});
