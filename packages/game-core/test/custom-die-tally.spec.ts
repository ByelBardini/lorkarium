import { describe, expect, it } from 'vitest';
import { customDieTallyOf } from '../src/custom-die-tally';
import type { CustomDieFace } from '../src/custom-die';
import {
  FATE_BLANK,
  FATE_MINUS,
  FATE_PLUS,
  LORK_SYMBOLS,
  PAIRED_SYMBOLS,
  faceOf,
  lorkFace,
  optionOf,
} from './support/custom-die-fixtures';

function rolledOf(...faces: CustomDieFace[]): { face: CustomDieFace }[] {
  return faces.map((face) => ({ face }));
}

const LORK_1_3_6 = rolledOf(lorkFace('1'), lorkFace('3'), lorkFace('6'));

describe('customDieTallyOf', () => {
  it('Lork 1, 3 and 6 without picks count the simple face and leave 2 mixed pending', () => {
    expect(customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, [null, null, null])).toEqual({
      raw: { p: 2 },
      net: { p: 2 },
      value: 0,
      pending: 2,
    });
  });

  it('Lork 1, 3 and 6 with picks first and second count the chosen options', () => {
    expect(customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, [null, 0, 1])).toEqual({
      raw: { p: 3, x: 1 },
      net: { p: 3, x: 1 },
      value: 0,
      pending: 0,
    });
  });

  it('a closed roll with no picks drops the mixed faces and leaves nothing pending', () => {
    expect(customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, [null, null, null], 'closed')).toEqual({
      raw: { p: 2 },
      net: { p: 2 },
      value: 0,
      pending: 0,
    });
  });

  it('Fate + + − + adds the values to 2 with no symbols', () => {
    const fate = rolledOf(FATE_PLUS, FATE_PLUS, FATE_MINUS, FATE_PLUS);
    expect(customDieTallyOf(fate, [], [null, null, null, null])).toEqual({
      raw: {},
      net: {},
      value: 2,
      pending: 0,
    });
  });

  it('a blank face counts nothing', () => {
    expect(customDieTallyOf(rolledOf(FATE_BLANK), [], [null])).toEqual({
      raw: {},
      net: {},
      value: 0,
      pending: 0,
    });
  });

  it('3 successes and 1 failure net 2 successes and keep the raw counts', () => {
    const rolled = rolledOf(
      faceOf('S', optionOf({ s: 2 })),
      faceOf('S', optionOf({ s: 1 })),
      faceOf('F', optionOf({ f: 1 })),
    );
    expect(customDieTallyOf(rolled, PAIRED_SYMBOLS, [null, null, null])).toEqual({
      raw: { s: 3, f: 1 },
      net: { s: 2 },
      value: 0,
      pending: 0,
    });
  });

  it('2 successes and 2 failures cancel out to an empty net', () => {
    const rolled = rolledOf(
      faceOf('SF', optionOf({ s: 2, f: 1 })),
      faceOf('F', optionOf({ f: 1 })),
    );
    expect(customDieTallyOf(rolled, PAIRED_SYMBOLS, [null, null])).toEqual({
      raw: { s: 2, f: 2 },
      net: {},
      value: 0,
      pending: 0,
    });
  });

  it('a pair declared on one side cancels the same way from the other side', () => {
    const oneSided = [
      { id: 's', name: 'Sucesso', cancels: null },
      { id: 'f', name: 'Falha', cancels: 's' },
    ];
    const rolled = rolledOf(faceOf('S', optionOf({ s: 1 })), faceOf('F', optionOf({ f: 3 })));
    expect(customDieTallyOf(rolled, oneSided, [null, null]).net).toEqual({ f: 2 });
  });

  it('the symbols come in the order of the table list, not of the faces', () => {
    const rolled = rolledOf(faceOf('X', optionOf({ x: 1 })), faceOf('P', optionOf({ p: 1 })));
    const tally = customDieTallyOf(rolled, LORK_SYMBOLS, [null, null]);
    expect(Object.keys(tally.raw)).toEqual(['p', 'x']);
    expect(Object.keys(tally.net)).toEqual(['p', 'x']);
  });

  it('a value on a chosen option joins the total and a pending one does not', () => {
    const mixed = faceOf('M', optionOf({ p: 1 }, 3), optionOf({ c: 1 }, -2));
    const rolled = rolledOf(mixed, mixed, faceOf('V', optionOf({}, 5)));
    expect(customDieTallyOf(rolled, LORK_SYMBOLS, [1, null, null])).toEqual({
      raw: { c: 1 },
      net: { c: 1 },
      value: 3,
      pending: 1,
    });
  });

  it('a pick for a simple face is refused citing the die index', () => {
    expect(() => customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, [0, null, null])).toThrow(
      new RangeError('Pick 0 for die 0 is invalid: its face has 1 option, expected null.'),
    );
  });

  it('pick 1 on a face without a second option is refused', () => {
    const rolled = rolledOf(FATE_BLANK);
    expect(() => customDieTallyOf(rolled, [], [1])).toThrow(
      new RangeError('Pick 1 for die 0 is invalid: its face has 0 options, expected null.'),
    );
  });

  it('picks of a different length than the dice are refused', () => {
    expect(() => customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, [null])).toThrow(
      new RangeError('Custom die picks have 1 entries: expected 3, one per rolled die.'),
    );
  });

  it('a face with a symbol missing from the list is refused citing it', () => {
    const rolled = rolledOf(faceOf('Z', optionOf({ zz: 1 })));
    expect(() => customDieTallyOf(rolled, LORK_SYMBOLS, [null])).toThrow(
      new RangeError("Custom die tally met unknown symbol 'zz': expected one of p, c, x."),
    );
  });

  it('the same input gives the same tally and the arguments stay untouched', () => {
    const picks = [null, 0, 1] as const;
    const before = JSON.stringify([LORK_1_3_6, LORK_SYMBOLS, picks]);
    const first = customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, picks);
    const second = customDieTallyOf(LORK_1_3_6, LORK_SYMBOLS, picks);
    expect(second).toEqual(first);
    expect(JSON.stringify([LORK_1_3_6, LORK_SYMBOLS, picks])).toBe(before);
  });
});
