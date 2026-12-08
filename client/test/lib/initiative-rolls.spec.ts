import type { CombatantDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import {
  blankNpcEntriesOf,
  canRollInitiative,
  canTypeInitiative,
  isPlayerEntry,
  missingInitiativeCount,
} from '@/lib/initiative-rolls';
import { ANA } from '../support/auth-api-fake';
import {
  BIA_AT_TABLE,
  CAIO_AT_TABLE,
  lyra,
  soloCombatant,
  vharnCombat,
} from '../support/table-session-fixtures';

const PLAYERS = [BIA_AT_TABLE.userId, CAIO_AT_TABLE.userId];
const KAEL = lyra({ id: 'kael-token', name: 'Kael', controllerIds: [BIA_AT_TABLE.userId] });
const ORC = lyra({ id: 'orc-token', name: 'Orc', controllerIds: [ANA.id], canControl: false });
const BANDIT_A = lyra({ id: 'bandit-a', name: 'Bandido 1', controllerIds: [] });
const BANDIT_B = lyra({ id: 'bandit-b', name: 'Bandido 2', controllerIds: [] });
const TOKENS = [KAEL, ORC, BANDIT_A, BANDIT_B];

const KAEL_ENTRY = soloCombatant('e-kael', KAEL.id, null, 0);
const ORC_ENTRY = soloCombatant('e-orc', ORC.id, null, 1);
const BANDITS: CombatantDto = {
  id: 'e-bandits',
  name: 'Bandido',
  tokenIds: [BANDIT_A.id, BANDIT_B.id],
  initiative: null,
  tieOrder: 2,
};
const LAIR: CombatantDto = {
  id: 'e-lair',
  name: 'Covil',
  tokenIds: [],
  initiative: 20,
  tieOrder: 3,
};

const ROLLING = { isMaster: false, playersRoll: true };
const TYPING = { isMaster: false, playersRoll: false };
const MASTER = { isMaster: true, playersRoll: true };

describe('isPlayerEntry', () => {
  it('Kael, played by Bia, is a player entry', () => {
    expect(isPlayerEntry(KAEL_ENTRY, TOKENS, PLAYERS)).toBe(true);
  });

  it('the Orc, controlled only by the master, is an NPC', () => {
    expect(isPlayerEntry(ORC_ENTRY, TOKENS, PLAYERS)).toBe(false);
  });

  it('an entry without a token (the lair) is an NPC', () => {
    expect(isPlayerEntry(LAIR, TOKENS, PLAYERS)).toBe(false);
  });

  it('a group with one player token among NPCs is a player entry', () => {
    const mixed = { ...BANDITS, tokenIds: [BANDIT_A.id, KAEL.id] };

    expect(isPlayerEntry(mixed, TOKENS, PLAYERS)).toBe(true);
  });
});

describe('blankNpcEntriesOf', () => {
  it('takes the blank NPC entries in order, the Bandido group once, never Kael nor a rolled lair', () => {
    const combat = vharnCombat({ combatants: [KAEL_ENTRY, ORC_ENTRY, BANDITS, LAIR] });

    expect(blankNpcEntriesOf(combat, TOKENS, PLAYERS)).toEqual([ORC_ENTRY, BANDITS]);
  });

  it('is empty once every NPC has a value', () => {
    const combat = vharnCombat({ combatants: [KAEL_ENTRY, { ...ORC_ENTRY, initiative: 9 }] });

    expect(blankNpcEntriesOf(combat, TOKENS, PLAYERS)).toEqual([]);
  });
});

describe('missingInitiativeCount', () => {
  it('counts the blank entries, players and NPCs alike', () => {
    const combat = vharnCombat({ combatants: [KAEL_ENTRY, ORC_ENTRY, BANDITS, LAIR] });

    expect(missingInitiativeCount(combat)).toBe(3);
  });

  it('is zero when everyone rolled', () => {
    expect(missingInitiativeCount(vharnCombat())).toBe(0);
  });
});

describe('canRollInitiative', () => {
  it('Bia rolls her blank Kael while the table rolls', () => {
    expect(canRollInitiative(KAEL_ENTRY, TOKENS, ROLLING)).toBe(true);
  });

  it('Bia does not roll a Kael that already has a value', () => {
    expect(canRollInitiative({ ...KAEL_ENTRY, initiative: 12 }, TOKENS, ROLLING)).toBe(false);
  });

  it('Bia does not roll with the table option off', () => {
    expect(canRollInitiative(KAEL_ENTRY, TOKENS, TYPING)).toBe(false);
  });

  it('Bia does not roll the Orc she does not run', () => {
    expect(canRollInitiative(ORC_ENTRY, TOKENS, ROLLING)).toBe(false);
  });

  it('the master rolls any entry, rolled or not, with the option off', () => {
    const rolled = { ...ORC_ENTRY, initiative: 9 };

    expect(canRollInitiative(rolled, TOKENS, { isMaster: true, playersRoll: false })).toBe(true);
    expect(canRollInitiative(LAIR, TOKENS, MASTER)).toBe(true);
  });
});

describe('canTypeInitiative', () => {
  it('Bia does not type Kael while the table rolls', () => {
    expect(canTypeInitiative(KAEL_ENTRY, TOKENS, ROLLING)).toBe(false);
  });

  it('Bia types Kael with the option off, as before', () => {
    expect(canTypeInitiative(KAEL_ENTRY, TOKENS, TYPING)).toBe(true);
  });

  it('Bia never types the Orc she does not run', () => {
    expect(canTypeInitiative(ORC_ENTRY, TOKENS, TYPING)).toBe(false);
  });

  it('the master always types', () => {
    expect(canTypeInitiative(ORC_ENTRY, TOKENS, MASTER)).toBe(true);
  });
});
