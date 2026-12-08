import { initiativeExpressionOf } from '@lorkarium/game-core';
import { initiativeModifierMessage } from '@/features/board/board-messages';

/** Why the modifier cannot be rolled with the table's formula (unreadable, a table die, too
 *  long), or `null`: checked before anything is sent, by the tracker's dice and the prompt.
 *
 *  Example: `initiativeModifierProblemOf('1d20', '5+d') // 'Modificador ilegível: …'` */
export function initiativeModifierProblemOf(formula: string, modifier: string): string | null {
  try {
    initiativeExpressionOf(formula, modifier);
    return null;
  } catch (error) {
    return initiativeModifierMessage(error);
  }
}
