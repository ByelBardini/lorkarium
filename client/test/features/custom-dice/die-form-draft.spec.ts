import { describe, expect, it } from 'vitest';
import {
  dieDraftOf,
  newDieDraft,
  optionOf,
  sentDieOf,
  toggledSymbol,
  withCount,
  withMixed,
  withOption,
  withShape,
} from '@/features/custom-dice/die-form-draft';
import { FALHA, FALHA_ID, FATE, LORK, SUCESSO, SUCESSO_ID } from '../../support/custom-dice-fakes';

const BLANK = { label: '', imageAssetId: null, options: [] };
const SYMBOLS = [SUCESSO, FALHA];

describe('newDieDraft', () => {
  it('starts a nameless d6 of six blank faces', () => {
    expect(newDieDraft()).toEqual({ name: '', code: '', shape: 'd6', faces: Array(6).fill(BLANK) });
  });
});

describe('withShape', () => {
  it('a bigger shape keeps the faces written and pads the rest blank', () => {
    const lork = dieDraftOf(LORK);
    const d6 = withShape(lork, 'd6');
    expect(d6.faces).toEqual([...LORK.faces, BLANK, BLANK]);
  });

  it('a smaller shape drops the faces past its count', () => {
    const d4 = withShape(dieDraftOf(FATE), 'd4');
    expect(d4.shape).toBe('d4');
    expect(d4.faces).toEqual(FATE.faces.slice(0, 4));
  });
});

describe('options of a face', () => {
  it('an option the face does not have yet reads as empty', () => {
    expect(optionOf(BLANK, 1)).toEqual({ symbols: [], value: null });
  });

  it('writing the first option of a blank face creates it', () => {
    const option = { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null };
    expect(withOption(BLANK, 0, option).options).toEqual([option]);
  });

  it('a symbol off the option is added once; on it, it is taken off', () => {
    const on = toggledSymbol({ symbols: [], value: 3 }, FALHA_ID);
    expect(on).toEqual({ symbols: [{ symbolId: FALHA_ID, count: 1 }], value: 3 });
    expect(toggledSymbol(on, FALHA_ID)).toEqual({ symbols: [], value: 3 });
  });

  it.each([
    [0, 1],
    [4, 4],
    [12, 9],
  ])('a count of %i is kept as %i', (count, kept) => {
    const option = { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null };
    expect(withCount(option, SUCESSO_ID, count).symbols).toEqual([
      { symbolId: SUCESSO_ID, count: kept },
    ]);
  });

  it('turning a face mixed adds an empty second option, and off drops it', () => {
    const simple = LORK.faces[0]!;
    const mixed = withMixed(simple, true);
    expect(mixed.options).toEqual([simple.options[0], { symbols: [], value: null }]);
    expect(withMixed(mixed, false).options).toEqual([simple.options[0]]);
  });

  it('a blank face turned mixed holds two empty options', () => {
    expect(withMixed(BLANK, true).options).toEqual([
      { symbols: [], value: null },
      { symbols: [], value: null },
    ]);
  });
});

describe('sentDieOf', () => {
  it('sends the name trimmed and a lone empty option as a blank face', () => {
    const draft = {
      ...newDieDraft(),
      name: '  Moeda ',
      code: 'M',
      shape: 'd4' as const,
      faces: [withOption(BLANK, 0, { symbols: [], value: null }), BLANK, BLANK, BLANK],
    };
    expect(sentDieOf(draft, SYMBOLS)).toEqual({
      ok: true,
      die: { name: 'Moeda', code: 'M', shape: 'd4', faces: [BLANK, BLANK, BLANK, BLANK] },
    });
  });

  // Regression: "Lork d4" with code "4L" kept "Criar dado" off and said nothing (2026-12-07).
  it('says the code starts with a letter, naming the code typed', () => {
    expect(sentDieOf({ ...dieDraftOf(LORK), code: '4L' }, SYMBOLS)).toEqual({
      ok: false,
      problem: {
        field: 'code',
        message: '"4L" não serve: o código começa por uma letra (A a Z), como L4, F, Lk8.',
      },
    });
  });

  it.each([
    ['an empty name', { name: '  ' }, 'name', 'Informe o nome do dado.'],
    [
      'an empty code',
      { code: '' },
      'code',
      'Informe o código: uma letra e até 7 letras ou números, como L4, F, Lk8.',
    ],
    [
      'a code with a sign',
      { code: 'L-4' },
      'code',
      '"L-4" não serve: depois da primeira letra, só letras e números (sem espaço, acento ou sinal), como L4, F, Lk8.',
    ],
    [
      'a code of 9 characters',
      { code: 'Lorkarium' },
      'code',
      '"Lorkarium" tem 9 caracteres: o código vai até 8.',
    ],
  ])('refuses %s, saying why under its field', (_case, change, field, message) => {
    expect(sentDieOf({ ...dieDraftOf(LORK), ...change }, SYMBOLS)).toEqual({
      ok: false,
      problem: { field, message },
    });
  });

  it('refuses a face that gives a symbol the table no longer has, naming the face', () => {
    expect(sentDieOf(dieDraftOf(LORK), [SUCESSO])).toEqual({
      ok: false,
      problem: {
        field: 'faces',
        message: 'A face 3 dá um símbolo que a mesa não tem mais: tire-o dessa face.',
      },
    });
  });

  it('a face of blanks and a face giving a value and a symbol together are sent', () => {
    const face = {
      label: '4',
      imageAssetId: null,
      options: [{ symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: 1 }],
    };
    const draft = {
      name: 'Lork d4',
      code: 'L4',
      shape: 'd4' as const,
      faces: [BLANK, BLANK, BLANK, face],
    };
    expect(sentDieOf(draft, SYMBOLS)).toEqual({ ok: true, die: draft });
  });

  it('sends a whole die as the request carries it', () => {
    expect(sentDieOf(dieDraftOf(FATE), [])).toEqual({
      ok: true,
      die: { name: 'Fate', code: 'F', shape: 'd6', faces: FATE.faces },
    });
  });
});
