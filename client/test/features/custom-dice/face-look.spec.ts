import { describe, expect, it } from 'vitest';
import { faceBackgroundOf, faceTitleOf } from '@/features/custom-dice/face-look';
import type { CustomDieFaceDto } from '@lorkarium/contracts';
import { FALHA, FALHA_ID, FATE, LORK, SUCESSO, SUCESSO_ID } from '../../support/custom-dice-fakes';

const SYMBOLS = [SUCESSO, FALHA];

describe('faceTitleOf', () => {
  it.each([
    ['a value face', FATE.faces[4]!, 'Vale -1'],
    ['a blank face', FATE.faces[2]!, 'Em branco'],
    ['a face of 2 Sucesso', LORK.faces[1]!, '2 Sucesso'],
    ['the mixed face', LORK.faces[3]!, 'Sucesso ou Falha'],
  ])('reads %s', (_case, face, title) => {
    expect(faceTitleOf(face, SYMBOLS)).toBe(title);
  });

  it('a symbol gone from the list reads as "?"', () => {
    expect(faceTitleOf(LORK.faces[0]!, [])).toBe('?');
  });
});

function giving(...given: [string, number][]): CustomDieFaceDto {
  const symbols = given.map(([symbolId, count]) => ({ symbolId, count }));
  return { label: '4', imageAssetId: null, options: [{ symbols, value: 1 }] };
}

describe('faceBackgroundOf', () => {
  it('a face with no symbol wears the muted surface', () => {
    expect(faceBackgroundOf(FATE.faces[0]!, SYMBOLS)).toBe('var(--muted)');
  });

  it('a face of one symbol is that color whole, whatever its count', () => {
    expect(faceBackgroundOf(LORK.faces[1]!, SYMBOLS)).toBe('#e0b25c');
  });

  // Regression: Pressão + Precisão on one face showed only the first color (2026-12-07).
  it('a face giving two symbols splits into two bands at 135°, one per color', () => {
    expect(faceBackgroundOf(giving([SUCESSO_ID, 1], [FALHA_ID, 1]), SYMBOLS)).toBe(
      'linear-gradient(135deg, #e0b25c 50%, #7c3aed 50%)',
    );
  });

  it('the bands follow the table’s list of symbols, not the face’s order', () => {
    expect(faceBackgroundOf(giving([FALHA_ID, 1], [SUCESSO_ID, 1]), SYMBOLS)).toBe(
      'linear-gradient(135deg, #e0b25c 50%, #7c3aed 50%)',
    );
  });

  // On a square cut at 135°, 2/3 of the area ends 59.18% along the diagonal, not at 66.67%.
  it('each band covers its weight’s share of the area: 2 Sucesso + 1 Falha', () => {
    expect(faceBackgroundOf(giving([SUCESSO_ID, 2], [FALHA_ID, 1]), SYMBOLS)).toBe(
      'linear-gradient(135deg, #e0b25c 59.18%, #7c3aed 59.18%)',
    );
  });

  it('a mixed face weighs both options: Sucesso or Falha is half each', () => {
    expect(faceBackgroundOf(LORK.faces[3]!, SYMBOLS)).toBe(
      'linear-gradient(135deg, #e0b25c 50%, #7c3aed 50%)',
    );
  });

  it('a mixed face whose second option gives no symbol is its one color whole', () => {
    const face = {
      ...LORK.faces[0]!,
      options: [LORK.faces[0]!.options[0]!, { symbols: [], value: null }],
    };
    expect(faceBackgroundOf(face, SYMBOLS)).toBe('#e0b25c');
  });

  it('a symbol the table lost paints nothing, instead of breaking the page', () => {
    expect(faceBackgroundOf(giving([SUCESSO_ID, 1], [FALHA_ID, 1]), [SUCESSO])).toBe('#e0b25c');
    expect(faceBackgroundOf(LORK.faces[0]!, [])).toBe('var(--muted)');
  });
});
