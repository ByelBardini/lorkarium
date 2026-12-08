import { describe, expect, it } from 'vitest';
import {
  initiativeModifierKeyOf,
  readInitiativeModifier,
  writeInitiativeModifier,
} from '@/lib/initiative-modifier-memory';
import { StorageFake } from '../support/storage-fake';

const BIA_KAEL = { accountId: 'bia', campaignId: 'vharn', tokenId: 'kael' };

describe('the modifier remembered by token', () => {
  it('keys by account, table and token', () => {
    expect(initiativeModifierKeyOf(BIA_KAEL)).toBe('lorkarium.initiative.bia.vharn.kael');
  });

  it('reads back the 5+1d6 it wrote', () => {
    const storage = new StorageFake();

    writeInitiativeModifier(storage, initiativeModifierKeyOf(BIA_KAEL), '5+1d6');

    expect(readInitiativeModifier(storage, initiativeModifierKeyOf(BIA_KAEL))).toBe('5+1d6');
  });

  it('another table or another token starts empty', () => {
    const storage = new StorageFake();
    writeInitiativeModifier(storage, initiativeModifierKeyOf(BIA_KAEL), '5+1d6');

    const otherTable = initiativeModifierKeyOf({ ...BIA_KAEL, campaignId: 'outra' });
    const otherToken = initiativeModifierKeyOf({ ...BIA_KAEL, tokenId: 'lobo' });
    expect(readInitiativeModifier(storage, otherTable)).toBe('');
    expect(readInitiativeModifier(storage, otherToken)).toBe('');
  });

  it('a storage that throws reads empty and writing does not throw', () => {
    const storage = new StorageFake(true);
    const key = initiativeModifierKeyOf(BIA_KAEL);

    expect(() => writeInitiativeModifier(storage, key, '5+1d6')).not.toThrow();
    expect(readInitiativeModifier(storage, key)).toBe('');
  });
});
