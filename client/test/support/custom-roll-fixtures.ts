import type { DiceRolledDto } from '@lorkarium/contracts';
import {
  FALHA,
  FALHA_ID,
  FATE,
  SUCESSO,
  SUCESSO_ID,
  dieInputOf,
  lorkRolled,
} from './custom-dice-fakes';

/** Bia's `2dL` whose mixed face waits until `closesInMs` after the wall clock's 0 (the fake's
 *  start): revealed at 2400 ms like every `biaRolled`.
 *
 *  Example: `lorkClosingIn(2400 + 252_000) // "4:12" once revealed` */
export function lorkClosingIn(
  closesInMs: number,
  overrides: Partial<DiceRolledDto> = {},
): DiceRolledDto {
  return lorkRolled({
    choice: { pending: true, closesAt: new Date(closesInMs).toISOString() },
    ...overrides,
  });
}

/** Caio's "Superar" `4dF+1`: +, +, blank, − and the +1 → 2 on the dice, 3 in all. */
export function fateRolled(overrides: Partial<DiceRolledDto> = {}): DiceRolledDto {
  const die = (face: number) =>
    ({ sides: 6, value: face + 1, status: 'kept', custom: { die: 0, face } }) as const;
  return lorkRolled({
    label: 'Superar',
    customDice: [dieInputOf(FATE)],
    customSymbols: [],
    choice: null,
    parts: [
      {
        label: 'Superar',
        expression: '4dF+1',
        total: 3,
        dice: [die(0), die(1), die(2), die(4)],
        tally: { raw: {}, net: {}, value: 2, pending: 0 },
      },
    ],
    total: 3,
    ...overrides,
  });
}

/** Sucesso 3 − Falha 1: the pair cancels to 2 Sucesso. */
export function cancelledRolled(overrides: Partial<DiceRolledDto> = {}): DiceRolledDto {
  return lorkRolled({
    choice: null,
    customSymbols: [SUCESSO, FALHA],
    parts: [
      {
        label: null,
        expression: '4dL',
        total: 0,
        dice: [],
        tally: {
          raw: { [SUCESSO_ID]: 3, [FALHA_ID]: 1 },
          net: { [SUCESSO_ID]: 2 },
          value: 0,
          pending: 0,
        },
      },
    ],
    ...overrides,
  });
}
