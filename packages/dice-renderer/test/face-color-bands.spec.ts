import { describe, expect, it } from 'vitest';
import { faceColorBandsOf } from '../src/face-color-bands';
import type { CustomFaceInput, CustomSymbolInput } from '../src/dice-roll-input';

const PRECISAO = '11111111-1111-4111-8111-111111111111';
const CONTROLE = '22222222-2222-4222-8222-222222222222';
const AMEACA = '33333333-3333-4333-8333-333333333333';
const RUBI = '44444444-4444-4444-8444-444444444444';

// Table order: Precisão, Controle, Ameaça, Rubi (Rubi shares the color of Ameaça).
const SYMBOLS: readonly CustomSymbolInput[] = [
  { id: PRECISAO, color: 'gold' },
  { id: CONTROLE, color: '#2e86de' },
  { id: AMEACA, color: '#c0392b' },
  { id: RUBI, color: '#c0392b' },
];

type Given = readonly [string, number];

function faceOf(...options: (readonly Given[])[]): CustomFaceInput {
  return {
    label: '',
    imageAssetId: null,
    options: options.map((symbols) => ({
      symbols: symbols.map(([symbolId, count]) => ({ symbolId, count })),
      value: null,
    })),
  };
}

describe('faceColorBandsOf', () => {
  it('a face without symbols is one band in the die color (null)', () => {
    expect(faceColorBandsOf(faceOf(), SYMBOLS)).toEqual([{ color: null, fraction: 1, rank: 4 }]);
  });

  it('one color is the whole face', () => {
    expect(faceColorBandsOf(faceOf([[CONTROLE, 1]]), SYMBOLS)).toEqual([
      { color: '#2e86de', fraction: 1, rank: 1 },
    ]);
  });

  it('each color weighs the sum of its counts: Precisão ×2 + Controle ×1 = 2/3 and 1/3', () => {
    const bands = faceColorBandsOf(
      faceOf([
        [PRECISAO, 2],
        [CONTROLE, 1],
      ]),
      SYMBOLS,
    );

    expect(bands.map((band) => band.color)).toEqual(['gold', '#2e86de']);
    expect(bands[0]!.fraction).toBeCloseTo(2 / 3, 9);
    expect(bands[1]!.fraction).toBeCloseTo(1 / 3, 9);
  });

  it('a mixed face weighs both options together, with no treatment of its own', () => {
    const bands = faceColorBandsOf(faceOf([[AMEACA, 1]], [[PRECISAO, 1]]), SYMBOLS);

    expect(bands).toEqual([
      { color: 'gold', fraction: 0.5, rank: 0 },
      { color: '#c0392b', fraction: 0.5, rank: 2 },
    ]);
  });

  it('bands follow the table order of the symbols, not the order on the face', () => {
    const bands = faceColorBandsOf(
      faceOf([
        [AMEACA, 1],
        [CONTROLE, 1],
        [PRECISAO, 1],
      ]),
      SYMBOLS,
    );

    expect(bands.map((band) => band.color)).toEqual(['gold', '#2e86de', '#c0392b']);
  });

  it('two symbols of the same color share one band, ranked by the first of them in the table', () => {
    const rubiFirst = faceOf([
      [RUBI, 1],
      [AMEACA, 1],
    ]);
    const ameacaFirst = faceOf([
      [AMEACA, 1],
      [RUBI, 1],
    ]);

    const expected = [{ color: '#c0392b', fraction: 1, rank: 2 }];
    expect(faceColorBandsOf(rubiFirst, SYMBOLS)).toEqual(expected);
    expect(faceColorBandsOf(ameacaFirst, SYMBOLS)).toEqual(expected);
  });

  it('a value without symbol (the + of Fate) is the die color', () => {
    const fate: CustomFaceInput = {
      label: '+',
      imageAssetId: null,
      options: [{ symbols: [], value: 1 }],
    };

    expect(faceColorBandsOf(fate, SYMBOLS)).toEqual([{ color: null, fraction: 1, rank: 4 }]);
  });

  it('a symbol missing from the list is refused citing its id', () => {
    const missing = '55555555-5555-4555-8555-555555555555';

    expect(() => faceColorBandsOf(faceOf([[missing, 1]]), SYMBOLS)).toThrow(
      `Custom die symbol "${missing}" is not in the roll's symbols: expected one of ${PRECISAO}, ${CONTROLE}, ${AMEACA}, ${RUBI}.`,
    );
  });
});
