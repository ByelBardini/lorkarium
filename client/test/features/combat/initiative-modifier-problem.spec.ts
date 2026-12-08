import { describe, expect, it } from 'vitest';
import { initiativeModifierProblemOf } from '@/features/combat/initiative-modifier-problem';

describe('initiativeModifierProblemOf', () => {
  it('a readable modifier, dice or number, has no problem', () => {
    expect(initiativeModifierProblemOf('1d20', '5+1d6')).toBeNull();
    expect(initiativeModifierProblemOf('1d20', '')).toBeNull();
  });

  it('an unreadable modifier says why', () => {
    expect(initiativeModifierProblemOf('1d20', '5+d')).toMatch(/^Modificador ilegível: /);
  });

  it('a table die is refused', () => {
    expect(initiativeModifierProblemOf('1d20', '1dF')).toBe(
      'O modificador só leva dados numerados e números: nada de dado da mesa.',
    );
  });
});
