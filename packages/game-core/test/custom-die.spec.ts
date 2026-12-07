import { describe, expect, it } from 'vitest';
import {
  CUSTOM_DIE_LIMITS,
  customDieFaceCountOf,
  requireCustomDie,
  requireSymbolPairs,
  type CustomDieDefinition,
  type CustomDieSymbol,
} from '../src/custom-die';
import { LORK_D8, LORK_SYMBOLS, faceOf, optionOf } from './support/custom-die-fixtures';

function lorkWith(change: Partial<CustomDieDefinition>): CustomDieDefinition {
  return { ...LORK_D8, ...change };
}

function lorkWithFace0(...options: ReturnType<typeof optionOf>[]): CustomDieDefinition {
  return lorkWith({ faces: [faceOf('1', ...options), ...LORK_D8.faces.slice(1)] });
}

describe('CUSTOM_DIE_LIMITS', () => {
  it('holds the numbers the contracts repeat', () => {
    expect(CUSTOM_DIE_LIMITS).toEqual({
      codeMaxLength: 8,
      labelMaxLength: 3,
      countMax: 9,
      valueMin: -99,
      valueMax: 99,
      symbolsMax: 30,
      diceMax: 50,
    });
  });
});

describe('customDieFaceCountOf', () => {
  it.each([
    ['d4', 4],
    ['d6', 6],
    ['d8', 8],
    ['d10', 10],
    ['d12', 12],
    ['d20', 20],
  ] as const)('%s has %s faces', (shape, count) => {
    expect(customDieFaceCountOf(shape)).toBe(count);
  });

  it('the d100 tens die is not a custom die shape', () => {
    expect(() => customDieFaceCountOf('d100tens' as 'd8')).toThrow(
      new RangeError(
        "Custom die shape 'd100tens' is invalid: expected one of d4, d6, d8, d10, d12, d20.",
      ),
    );
  });
});

describe('requireCustomDie', () => {
  it('the Lork d8 with simple, doubled and mixed faces passes as it is', () => {
    expect(requireCustomDie(LORK_D8, LORK_SYMBOLS)).toBe(LORK_D8);
  });

  it('a d8 with 7 faces is refused citing the count and the shape', () => {
    const shortDie = lorkWith({ faces: LORK_D8.faces.slice(0, 7) });
    expect(() => requireCustomDie(shortDie, LORK_SYMBOLS)).toThrow(
      new RangeError('Custom die L8 has 7 faces: expected 8 for d8.'),
    );
  });

  it('a face with 3 options is refused citing the face index', () => {
    const tripled = lorkWithFace0(optionOf({ p: 1 }), optionOf({ c: 1 }), optionOf({ x: 1 }));
    expect(() => requireCustomDie(tripled, LORK_SYMBOLS)).toThrow(
      new RangeError('Custom die L8 face 0 has 3 options: expected 0 to 2.'),
    );
  });

  it('a label longer than 3 characters is refused citing it', () => {
    const longLabel = lorkWith({ faces: [faceOf('ABCD'), ...LORK_D8.faces.slice(1)] });
    expect(() => requireCustomDie(longLabel, LORK_SYMBOLS)).toThrow(
      new RangeError("Custom die L8 face 0 label 'ABCD' is invalid: expected 0 to 3 characters."),
    );
  });

  it('a 3-character label passes', () => {
    const label = lorkWith({ faces: [faceOf('+10'), ...LORK_D8.faces.slice(1)] });
    expect(requireCustomDie(label, LORK_SYMBOLS)).toBe(label);
  });

  it('an unknown symbol is refused citing its id', () => {
    const unknown = lorkWithFace0(optionOf({ zz: 1 }));
    expect(() => requireCustomDie(unknown, LORK_SYMBOLS)).toThrow(
      new RangeError("Custom die L8 face 0 uses unknown symbol 'zz': expected one of p, c, x."),
    );
  });

  it.each([0, 10, 1.5])('a symbol count of %s is refused', (count) => {
    const badCount = lorkWithFace0(optionOf({ p: count }));
    expect(() => requireCustomDie(badCount, LORK_SYMBOLS)).toThrow(
      new RangeError(
        `Custom die L8 face 0 symbol 'p' count ${count} is invalid: expected a whole number from 1 to 9.`,
      ),
    );
  });

  it.each([100, -100, 0.5])('a value of %s is refused', (value) => {
    const badValue = lorkWithFace0(optionOf({}, value));
    expect(() => requireCustomDie(badValue, LORK_SYMBOLS)).toThrow(
      new RangeError(
        `Custom die L8 face 0 value ${value} is invalid: expected a whole number from -99 to 99.`,
      ),
    );
  });

  it.each([99, -99])('a value of %s at the edge passes', (value) => {
    const edge = lorkWithFace0(optionOf({}, value));
    expect(requireCustomDie(edge, LORK_SYMBOLS)).toBe(edge);
  });

  it.each(['8x', 'ABCDEFGHI', '', 'L-8'])('the code %j is refused', (code) => {
    expect(() => requireCustomDie(lorkWith({ code }), LORK_SYMBOLS)).toThrow(
      new RangeError(
        `Custom die code '${code}' is invalid: expected a letter then up to 7 letters or digits.`,
      ),
    );
  });

  it('a code of 8 characters passes', () => {
    const longest = lorkWith({ code: 'Lork2024' });
    expect(requireCustomDie(longest, LORK_SYMBOLS)).toBe(longest);
  });

  it('a die on the d100 tens shape is refused', () => {
    const tens = lorkWith({ shape: 'd100tens' as 'd8' });
    expect(() => requireCustomDie(tens, LORK_SYMBOLS)).toThrow(
      new RangeError(
        "Custom die shape 'd100tens' is invalid: expected one of d4, d6, d8, d10, d12, d20.",
      ),
    );
  });
});

describe('requireSymbolPairs', () => {
  it('a reciprocal pair passes as it is', () => {
    const pair: CustomDieSymbol[] = [
      { id: 's', name: 'Sucesso', cancels: 'f' },
      { id: 'f', name: 'Falha', cancels: 's' },
    ];
    expect(requireSymbolPairs(pair)).toBe(pair);
  });

  it('a pair declared on one side only passes', () => {
    const oneSided: CustomDieSymbol[] = [
      { id: 's', name: 'Sucesso', cancels: 'f' },
      { id: 'f', name: 'Falha', cancels: null },
    ];
    expect(requireSymbolPairs(oneSided)).toBe(oneSided);
  });

  it('a pair pointing to a missing id is refused citing it', () => {
    const dangling: CustomDieSymbol[] = [{ id: 's', name: 'Sucesso', cancels: 'gone' }];
    expect(() => requireSymbolPairs(dangling)).toThrow(
      new RangeError("Symbol 's' cancels unknown symbol 'gone': expected one of s."),
    );
  });

  it('a symbol that cancels itself is refused', () => {
    const selfish: CustomDieSymbol[] = [{ id: 's', name: 'Sucesso', cancels: 's' }];
    expect(() => requireSymbolPairs(selfish)).toThrow(
      new RangeError("Symbol 's' cancels itself: expected another symbol or none."),
    );
  });

  it('a symbol paired with two others is refused citing both', () => {
    const triangle: CustomDieSymbol[] = [
      { id: 'a', name: 'A', cancels: 'b' },
      { id: 'b', name: 'B', cancels: 'c' },
      { id: 'c', name: 'C', cancels: null },
    ];
    expect(() => requireSymbolPairs(triangle)).toThrow(
      new RangeError(
        "Symbol 'b' is paired with 'a' and 'c': expected at most one pair per symbol.",
      ),
    );
  });
});
