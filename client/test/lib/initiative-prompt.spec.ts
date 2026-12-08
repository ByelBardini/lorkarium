import type { CombatantDto, CombatDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import {
  isInitiativePromptShown,
  pendingInitiativeOf,
  promptEntriesOf,
} from '@/lib/initiative-prompt';
import { CAIO_AT_TABLE, lyra, soloCombatant, vharnCombat } from '../support/table-session-fixtures';

// Bia runs Kael and Lobo; Caio runs Orin; the Goblin is the master's.
const KAEL = lyra({ id: 'kael-token', name: 'Kael' });
const LOBO = lyra({ id: 'lobo-token', name: 'Lobo' });
const ORIN = lyra({
  id: 'orin-token',
  name: 'Orin',
  controllerIds: [CAIO_AT_TABLE.userId],
  canControl: false,
});
const GOBLIN = lyra({ id: 'goblin-token', name: 'Goblin', controllerIds: [], canControl: false });
const TOKENS = [KAEL, LOBO, ORIN, GOBLIN];

const KAEL_ENTRY = soloCombatant('e-kael', KAEL.id, null, 0);
const LOBO_ENTRY = soloCombatant('e-lobo', LOBO.id, null, 1);
const ORIN_ENTRY = soloCombatant('e-orin', ORIN.id, null, 2);
const GOBLIN_ENTRY = soloCombatant('e-goblin', GOBLIN.id, null, 3);

const BIA = { isMaster: false, playersRoll: true };

function rolling(...combatants: CombatantDto[]): CombatDto {
  return vharnCombat({ rollingInitiative: true, currentCombatantId: null, combatants });
}

const idsOf = (entries: readonly CombatantDto[]): string[] => entries.map(({ id }) => id);

describe('pendingInitiativeOf', () => {
  const ALL_BLANK = rolling(KAEL_ENTRY, LOBO_ENTRY, ORIN_ENTRY, GOBLIN_ENTRY);

  it('Bia with Kael and Lobo blank has both, in the order of the combat', () => {
    expect(idsOf(pendingInitiativeOf(ALL_BLANK, TOKENS, BIA))).toEqual(['e-kael', 'e-lobo']);
  });

  it('a Kael already rolled leaves only Lobo', () => {
    const combat = rolling({ ...KAEL_ENTRY, initiative: 21 }, LOBO_ENTRY, ORIN_ENTRY);

    expect(idsOf(pendingInitiativeOf(combat, TOKENS, BIA))).toEqual(['e-lobo']);
  });

  it('with the table option off nobody is asked', () => {
    expect(pendingInitiativeOf(ALL_BLANK, TOKENS, { ...BIA, playersRoll: false })).toEqual([]);
  });

  it('the master is never asked: he rolls from the tracker', () => {
    expect(pendingInitiativeOf(ALL_BLANK, TOKENS, { ...BIA, isMaster: true })).toEqual([]);
  });

  it("Caio never sees Bia's entries, only his own Orin", () => {
    const caioTokens = TOKENS.map((token) => ({ ...token, canControl: token.id === ORIN.id }));

    expect(idsOf(pendingInitiativeOf(ALL_BLANK, caioTokens, BIA))).toEqual(['e-orin']);
  });

  it('an entry added mid-round asks too, out of the rolling phase', () => {
    const combat = vharnCombat({
      currentCombatantId: 'e-orin',
      combatants: [{ ...ORIN_ENTRY, initiative: 12 }, LOBO_ENTRY],
    });

    expect(idsOf(pendingInitiativeOf(combat, TOKENS, BIA))).toEqual(['e-lobo']);
  });

  it('no combat, no prompt', () => {
    expect(pendingInitiativeOf(null, TOKENS, BIA)).toEqual([]);
  });
});

describe('promptEntriesOf', () => {
  it('keeps the entries rolled from the prompt beside the blank ones, in the order of the combat', () => {
    const combat = rolling({ ...KAEL_ENTRY, initiative: 21 }, LOBO_ENTRY, GOBLIN_ENTRY);
    const pending = [LOBO_ENTRY];

    expect(idsOf(promptEntriesOf(combat, pending, ['e-kael']))).toEqual(['e-kael', 'e-lobo']);
  });

  it('forgets a rolled entry that left the combat', () => {
    const combat = rolling(LOBO_ENTRY);

    expect(idsOf(promptEntriesOf(combat, [LOBO_ENTRY], ['e-kael']))).toEqual(['e-lobo']);
  });

  it('no combat, no row', () => {
    expect(promptEntriesOf(null, [], ['e-kael'])).toEqual([]);
  });
});

describe('isInitiativePromptShown', () => {
  it('shows while some entry is blank', () => {
    expect(isInitiativePromptShown([LOBO_ENTRY], [])).toBe(true);
  });

  it('hides with nothing blank', () => {
    expect(isInitiativePromptShown([], [])).toBe(false);
  });

  it('"Rolar depois" hides the entries it saw', () => {
    expect(isInitiativePromptShown([KAEL_ENTRY, LOBO_ENTRY], ['e-kael', 'e-lobo'])).toBe(false);
  });

  it('a new blank entry after "Rolar depois" brings it back', () => {
    expect(isInitiativePromptShown([KAEL_ENTRY, LOBO_ENTRY], ['e-kael'])).toBe(true);
  });
});
