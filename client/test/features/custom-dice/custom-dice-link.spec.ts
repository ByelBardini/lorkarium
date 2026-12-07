import { describe, expect, it } from 'vitest';
import { UNEXPECTED_MESSAGE } from '@/features/campaigns/campaign-messages';
import {
  customDiceFailureMessage,
  diceMatching,
  symbolNamesOf,
} from '@/features/custom-dice/custom-dice-link';
import { FALHA, FATE, LORK, SUCESSO } from '../../support/custom-dice-fakes';

describe('customDiceFailureMessage', () => {
  it('a code taken names the code', () => {
    expect(customDiceFailureMessage({ kind: 'code_taken' }, 'F')).toBe(
      'Já há um dado com o código F nesta mesa.',
    );
  });

  it('a symbol in use names the symbol and the dice that give it', () => {
    expect(
      customDiceFailureMessage({ kind: 'symbol_in_use', dice: ['Lork', 'Genesys'] }, 'Sucesso'),
    ).toBe(
      'Sucesso está nas faces de Lork, Genesys. Tire o símbolo dessas faces antes de excluir.',
    );
  });

  it('the plan refusal is the plan sentence', () => {
    const failure = {
      kind: 'plan_limit' as const,
      planLimit: { resource: 'customDice' as const, limit: 5, plan: 'narrador' as const },
    };
    expect(customDiceFailureMessage(failure)).toBe(
      'Esta mesa usa o plano Narrador, que permite até 5 dados personalizados por mesa. A Lenda libera 20.',
    );
  });

  it('too many writes say how long to wait', () => {
    expect(customDiceFailureMessage({ kind: 'rate_limited', retryAfterSeconds: 12 })).toBe(
      'Muitas mudanças seguidas. Tente de novo em 12 s.',
    );
  });

  it.each(['unexpected', 'unauthenticated'] as const)(
    'a refusal %s, with no sentence of its own, reads as the unexpected one',
    (kind) => {
      expect(customDiceFailureMessage({ kind })).toBe(UNEXPECTED_MESSAGE);
    },
  );

  it('a symbol name taken has its own sentence', () => {
    expect(customDiceFailureMessage({ kind: 'symbol_name_taken' })).toBe(
      'Já há um símbolo com esse nome nesta mesa.',
    );
  });
});

describe('diceMatching', () => {
  const dice = [FATE, LORK, { ...LORK, id: FATE.id, name: 'Ação' }];

  it('keeps the dice whose name holds the text, case and accents aside', () => {
    expect(diceMatching(dice, ' aca ').map((die) => die.name)).toEqual(['Ação']);
    expect(diceMatching(dice, 'LOR').map((die) => die.name)).toEqual(['Lork']);
  });

  it('an empty search keeps them all', () => {
    expect(diceMatching(dice, '  ')).toEqual(dice);
  });
});

describe('symbolNamesOf', () => {
  it('lists the symbols the faces give once each, in the list order', () => {
    expect(symbolNamesOf(LORK, [FALHA, SUCESSO])).toEqual(['Falha', 'Sucesso']);
  });

  it('a die of values only gives none', () => {
    expect(symbolNamesOf(FATE, [SUCESSO, FALHA])).toEqual([]);
  });
});
