import { describe, expect, it } from 'vitest';
import {
  entryDefeated,
  missingInitiativeText,
  npcRollDoneText,
  roundsLeftText,
} from '@/features/combat/combat-view';
import { lyra } from '../../support/table-session-fixtures';

describe('entryDefeated', () => {
  it('an entry whose tokens are all defeated is defeated', () => {
    expect(entryDefeated([lyra({ defeated: true }), lyra({ id: 'b', defeated: true })])).toBe(true);
  });

  it('one living token keeps the entry alive', () => {
    expect(entryDefeated([lyra({ defeated: true }), lyra({ id: 'b' })])).toBe(false);
  });

  it('an entry with no token (the Covil) is never defeated', () => {
    expect(entryDefeated([])).toBe(false);
  });
});

describe('roundsLeftText', () => {
  it.each([
    [2, '2 rodadas'],
    [1, '1 rodada'],
    [null, 'sem limite'],
  ])('%s left reads "%s"', (rounds, text) => {
    expect(roundsLeftText(rounds)).toBe(text);
  });
});

describe('missingInitiativeText', () => {
  it.each([
    [2, 'Faltam 2'],
    [1, 'Falta 1'],
    [0, 'Todos rolaram'],
  ])('%i missing reads "%s"', (count, text) => {
    expect(missingInitiativeText(count)).toBe(text);
  });
});

describe('npcRollDoneText', () => {
  it.each([
    [1, '1 NPC rolado.'],
    [3, '3 NPCs rolados.'],
  ])('%i rolled reads "%s"', (count, text) => {
    expect(npcRollDoneText(count)).toBe(text);
  });
});
