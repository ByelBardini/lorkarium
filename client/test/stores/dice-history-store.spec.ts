import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import {
  DICE_HISTORY_LIMIT,
  createDiceHistoryStore,
  diceHistoryStorageKey,
  type DiceHistoryEntry,
  type DiceHistoryStore,
} from '@/stores/dice-history-store';
import { QUELM, VHARN } from '../support/campaigns-api-fake';
import { FALHA_ID, SUCESSO_ID, lorkChosen, lorkRolled } from '../support/custom-dice-fakes';
import { biaRolled, biaRolledKept, biaRolledSecretly, rollIdOf } from '../support/dice-fixtures';
import { StorageFake } from '../support/storage-fake';
import { biaJoined } from '../support/table-session-fixtures';

const KEY = `lorkarium.dice.${VHARN.id}`;
const BIA_KEPT = biaRolledKept();

describe('dice history store', () => {
  let storage: StorageFake;
  let store: StoreApi<DiceHistoryStore>;

  beforeEach(() => {
    storage = new StorageFake();
    store = createDiceHistoryStore({ campaignId: VHARN.id, storage });
  });

  function rolled(n: number) {
    return { kind: 'diceRolled', event: biaRolled({ rollId: rollIdOf(n) }) } as const;
  }

  it('a roll received at 1000 that settles in 2400 enters revealing at 3400', () => {
    store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);

    expect(store.getState().entries).toEqual([
      { kind: 'rolled', event: BIA_KEPT, receivedAtMs: 1000, revealAtMs: 3400 },
    ]);
  });

  it('the listeners hear the roll with its throw, and the history keeps it without the frames', () => {
    const heard: DiceHistoryEntry[] = [];
    store.getState().onNewEntry((entry) => heard.push(entry));

    store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);

    expect(heard.map(({ event }) => event)).toEqual([biaRolled()]);
    expect(store.getState().entries.map(({ event }) => event)).toEqual([BIA_KEPT]);
  });

  it('a secret notice enters as secret, revealing after its own settlesInMs', () => {
    store.getState().apply({ kind: 'diceRolledSecretly', event: biaRolledSecretly() }, 1000);

    expect(store.getState().entries).toEqual([
      { kind: 'secret', event: biaRolledSecretly(), receivedAtMs: 1000, revealAtMs: 1800 },
    ]);
  });

  it('the same rollId twice keeps one entry, the first', () => {
    store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);
    store.getState().apply({ kind: 'diceRolled', event: biaRolled({ total: 3 }) }, 2000);

    expect(store.getState().entries.map((entry) => entry.receivedAtMs)).toEqual([1000]);
  });

  it(`the ${DICE_HISTORY_LIMIT + 1}st roll takes the oldest out`, () => {
    for (let n = 0; n <= DICE_HISTORY_LIMIT; n += 1) store.getState().apply(rolled(n), n);

    const ids = store.getState().entries.map((entry) => entry.event.rollId);
    expect(ids).toHaveLength(200);
    expect(ids[0]).toBe(rollIdOf(1));
    expect(ids.at(-1)).toBe(rollIdOf(200));
  });

  it('an update that is not a roll, or a roll of another table, changes nothing', () => {
    store.getState().apply({ kind: 'memberJoined', event: biaJoined() }, 1000);
    store.getState().apply({ kind: 'diceRolled', event: biaRolled({ campaignId: QUELM.id }) }, 1);

    expect(store.getState().entries).toEqual([]);
    expect(storage.values.has(KEY)).toBe(false);
  });

  it('stores under lorkarium.dice.<campaignId>, and a new store (an F5) reads it back without the throw', () => {
    store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);
    store
      .getState()
      .apply(
        { kind: 'diceRolledSecretly', event: biaRolledSecretly({ rollId: rollIdOf(1) }) },
        1500,
      );

    expect(diceHistoryStorageKey(VHARN.id)).toBe(KEY);
    const reread = createDiceHistoryStore({ campaignId: VHARN.id, storage }).getState().entries;
    expect(reread).toEqual([
      {
        kind: 'rolled',
        event: BIA_KEPT,
        receivedAtMs: 1000,
        revealAtMs: 3400,
      },
      {
        kind: 'secret',
        event: biaRolledSecretly({ rollId: rollIdOf(1) }),
        receivedAtMs: 1500,
        revealAtMs: 2300,
      },
    ]);
  });

  it.each([
    ['not JSON', '{nope'],
    ['not a list', JSON.stringify({ entries: [] })],
    ['an entry outside the DTO', JSON.stringify([{ kind: 'rolled', event: { total: 1 } }])],
  ])('a stored history that is %s reads as empty', (_case, raw) => {
    storage.values.set(KEY, raw);
    expect(createDiceHistoryStore({ campaignId: VHARN.id, storage }).getState().entries).toEqual(
      [],
    );
  });

  it('a storage that throws starts empty and keeps the rolls in memory', () => {
    const broken = createDiceHistoryStore({ campaignId: VHARN.id, storage: new StorageFake(true) });

    broken.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);

    expect(broken.getState().entries).toHaveLength(1);
  });

  it('clear() empties the history and removes its key', () => {
    store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);

    store.getState().clear();

    expect(store.getState().entries).toEqual([]);
    expect(storage.values.has(KEY)).toBe(false);
  });

  describe('new entries', () => {
    it('onNewEntry hears each new roll once, with its throw, and not the repeated one', () => {
      const heard: DiceHistoryEntry[] = [];
      store.getState().onNewEntry((entry) => heard.push(entry));

      store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);
      store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1100);

      expect(heard).toEqual([
        { kind: 'rolled', event: biaRolled(), receivedAtMs: 1000, revealAtMs: 3400 },
      ]);
    });

    it('after unsubscribing nothing more is heard', () => {
      const heard: DiceHistoryEntry[] = [];
      const unsubscribe = store.getState().onNewEntry((entry) => heard.push(entry));

      unsubscribe();
      store.getState().apply({ kind: 'diceRolled', event: biaRolled() }, 1000);

      expect(heard).toEqual([]);
    });
  });

  describe('custom dice and the mixed choice', () => {
    const CLOSES_AT_MS = Date.parse('2026-10-25T20:05:00.000Z');
    const CHOSEN_TALLY = lorkChosen().parts[0]?.tally;

    function rolledLork() {
      store.getState().apply({ kind: 'diceRolled', event: lorkRolled() }, 1000);
    }

    function keptEvent() {
      const [entry] = store.getState().entries;
      if (entry?.kind !== 'rolled')
        throw new Error(`entry ${String(entry?.kind)}: expected rolled`);
      return entry.event;
    }

    it('a roll of custom dice keeps the face of each die, the copies and the open choice', () => {
      rolledLork();
      expect(keptEvent()).toEqual(lorkRolled());
    });

    it('a new store (an F5) reads the faces and the tally back', () => {
      rolledLork();
      const reread = createDiceHistoryStore({ campaignId: VHARN.id, storage }).getState().entries;
      expect(reread.map((entry) => entry.event)).toEqual([lorkRolled()]);
    });

    it('dice:chosen swaps the tally of each part and closes the choice of that roll', () => {
      rolledLork();
      store.getState().apply({ kind: 'diceChosen', event: lorkChosen() }, 2000);

      expect(keptEvent().parts[0]?.tally).toEqual(CHOSEN_TALLY);
      expect(keptEvent().parts[0]?.tally?.net).toEqual({ [SUCESSO_ID]: 1 });
      expect(keptEvent().choice).toBeNull();
    });

    it('dice:chosen leaves the faces, the total and the receipt as they were', () => {
      rolledLork();
      store.getState().apply({ kind: 'diceChosen', event: lorkChosen() }, 2000);

      const [entry] = store.getState().entries;
      expect(entry?.receivedAtMs).toBe(1000);
      expect(keptEvent().parts[0]?.dice).toEqual(lorkRolled().parts[0]?.dice);
      expect(keptEvent().total).toBe(lorkRolled().total);
    });

    it('dice:chosen is stored: an F5 reads the chosen tally back', () => {
      rolledLork();
      store.getState().apply({ kind: 'diceChosen', event: lorkChosen() }, 2000);

      const reread = createDiceHistoryStore({ campaignId: VHARN.id, storage }).getState().entries;
      expect(reread[0]?.event).toEqual(keptEvent());
    });

    it('a part chosen as null keeps no tally', () => {
      rolledLork();
      const chosen = lorkChosen({ parts: [{ tally: null }] });
      store.getState().apply({ kind: 'diceChosen', event: chosen }, 2000);

      expect(keptEvent().parts[0]).not.toHaveProperty('tally');
    });

    it('dice:chosen of an unknown roll, or of another table, changes nothing', () => {
      rolledLork();
      const before = store.getState().entries;

      store
        .getState()
        .apply({ kind: 'diceChosen', event: lorkChosen({ rollId: rollIdOf(9) }) }, 2000);
      store
        .getState()
        .apply({ kind: 'diceChosen', event: lorkChosen({ campaignId: QUELM.id }) }, 2000);

      expect(store.getState().entries).toBe(before);
    });

    it('dice:chosen does not reach onNewEntry: it is no new roll', () => {
      rolledLork();
      const heard: DiceHistoryEntry[] = [];
      store.getState().onNewEntry((entry) => heard.push(entry));

      store.getState().apply({ kind: 'diceChosen', event: lorkChosen() }, 2000);

      expect(heard).toEqual([]);
    });

    it('expireChoices past closesAt closes the choice and the mixed face keeps counting nothing', () => {
      rolledLork();
      store.getState().expireChoices(CLOSES_AT_MS);

      expect(keptEvent().choice).toBeNull();
      expect(keptEvent().parts[0]?.tally).toEqual(lorkRolled().parts[0]?.tally);
      expect(keptEvent().parts[0]?.tally?.raw).not.toHaveProperty(FALHA_ID);
    });

    it('expireChoices before closesAt leaves the choice open', () => {
      rolledLork();
      const before = store.getState().entries;

      store.getState().expireChoices(CLOSES_AT_MS - 1);

      expect(store.getState().entries).toBe(before);
      expect(keptEvent().choice).toEqual(lorkRolled().choice);
    });

    it('an expired choice is stored closed', () => {
      rolledLork();
      store.getState().expireChoices(CLOSES_AT_MS);

      const reread = createDiceHistoryStore({ campaignId: VHARN.id, storage }).getState().entries;
      const [entry] = reread;
      expect(entry?.kind === 'rolled' && entry.event.choice).toBeNull();
    });
  });
});
