import { requireInitiativeFormula } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { initiativeFormulaMessage } from '@/features/campaigns/campaign-settings-messages';

function refusalOf(formula: string): unknown {
  try {
    requireInitiativeFormula(formula);
  } catch (error) {
    return error;
  }
  throw new Error(`expected '${formula}' to be refused by requireInitiativeFormula`);
}

describe('initiativeFormulaMessage', () => {
  it('an unreadable formula says what is missing, in pt-BR', () => {
    expect(initiativeFormulaMessage(refusalOf('1d'))).toBe(
      'Fórmula ilegível: Faltou o número de faces.',
    );
  });

  it('a table die is refused by name', () => {
    expect(initiativeFormulaMessage(refusalOf('2dF'))).toBe(
      'A fórmula de iniciativa só leva dados numerados e números: nada de dado da mesa.',
    );
  });

  it('past 100 characters: the limit', () => {
    expect(initiativeFormulaMessage(refusalOf(`1d20${'+1'.repeat(50)}`))).toBe(
      'A fórmula pode ter no máximo 100 caracteres.',
    );
  });

  it('anything but a notation error is thrown again', () => {
    const bug = new TypeError('not a notation error');
    expect(() => initiativeFormulaMessage(bug)).toThrow(bug);
  });
});
