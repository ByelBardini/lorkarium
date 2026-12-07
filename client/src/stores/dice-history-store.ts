import {
  diceRolledDto,
  diceRolledSecretlyDto,
  type DiceRolledDto,
  type DiceChoicePartsDto,
  type DiceChosenDto,
  type DiceRolledSecretlyDto,
  type RolledDieDto,
  type RolledPartDto,
} from '@lorkarium/contracts';
import { z } from 'zod';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Unsubscribe } from '@/services/realtime-transport';
import type { TableSessionUpdate } from '@/services/table-session-api';
import type { TabStorage } from '@/stores/scene-tabs-storage';

/** The rolls one table keeps for this visit (an F5 included). */
export const DICE_HISTORY_LIMIT = 200;

const DICE_HISTORY_STORAGE_PREFIX = 'lorkarium.dice.';

/** One roll of the history. `receivedAtMs` and `revealAtMs` are wall-clock milliseconds (the
 *  store's `wallClock`, `Date.now` in the app), so they still mean something after an F5: the
 *  result shows as "…" until `revealAtMs`. A `secret` is the notice of a masters-only roll. */
export type DiceHistoryEntry =
  | Readonly<{ kind: 'rolled'; event: DiceRolledDto; receivedAtMs: number; revealAtMs: number }>
  | Readonly<{
      kind: 'secret';
      event: DiceRolledSecretlyDto;
      receivedAtMs: number;
      revealAtMs: number;
    }>;

export type DiceHistoryListener = (entry: DiceHistoryEntry) => void;

export type DiceHistoryState = Readonly<{
  campaignId: string;
  /** Oldest first, at most `DICE_HISTORY_LIMIT`. */
  entries: readonly DiceHistoryEntry[];
}>;

export type DiceHistoryStore = DiceHistoryState &
  Readonly<{
    /** Takes a `diceRolled` / `diceRolledSecretly` of this table; any other update is ignored,
     *  and so is a `rollId` already in the history. A `diceChosen` swaps the tally of that
     *  roll's parts and closes its choice (an unknown `rollId` is ignored). */
    apply: (update: TableSessionUpdate, receivedAtMs: number) => void;
    /** Leaving the table: forgets the history and its storage key. */
    clear: () => void;
    /** Closes every open choice whose `closesAt` is at or before `nowMs` (wall clock), with no
     *  request: the server forgot it already, and its mixed faces count nothing. */
    expireChoices: (nowMs: number) => void;
    /** Hears each roll as it enters (with its throw, for the 3D overlay and the sound), never
     *  the ones read back from the storage; `entries` keeps it without the throw. */
    onNewEntry: (listener: DiceHistoryListener) => Unsubscribe;
  }>;

export type DiceHistoryDeps = Readonly<{ campaignId: string; storage: TabStorage }>;

// Not a network DTO: only what this tab wrote for itself, read back defensively.
const storedEntriesSchema = z
  .array(
    z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('rolled'),
        event: diceRolledDto,
        receivedAtMs: z.number(),
        revealAtMs: z.number(),
      }),
      z.object({
        kind: z.literal('secret'),
        event: diceRolledSecretlyDto,
        receivedAtMs: z.number(),
        revealAtMs: z.number(),
      }),
    ]),
  )
  .max(DICE_HISTORY_LIMIT);

/** The `sessionStorage` key of one table's history.
 *
 *  Example: `diceHistoryStorageKey(campaignId) // 'lorkarium.dice.<campaignId>'` */
export function diceHistoryStorageKey(campaignId: string): string {
  return DICE_HISTORY_STORAGE_PREFIX + campaignId;
}

/** The dice history of one open table (Zustand vanilla, one per table, made by the open
 *  tables store), kept in `sessionStorage` so an F5 keeps it; a storage that throws (or is
 *  full) leaves it in memory.
 *
 *  Example: `createDiceHistoryStore({ campaignId, storage: sessionStorage }).getState().apply(update, Date.now())` */
export function createDiceHistoryStore(deps: DiceHistoryDeps): StoreApi<DiceHistoryStore> {
  const listeners = new Set<DiceHistoryListener>();
  return createStore<DiceHistoryStore>()((set, get) => {
    const replace = (entries: readonly DiceHistoryEntry[]): void => {
      if (entries === get().entries) return;
      set({ entries });
      writeStored(deps, entries);
    };
    return {
      campaignId: deps.campaignId,
      entries: readStored(deps),
      apply: (update, receivedAtMs) => {
        if (update.kind === 'diceChosen') {
          return replace(withChosen(get().entries, update.event, deps.campaignId));
        }
        const entry = entryOf(update, receivedAtMs, deps.campaignId);
        if (!entry || get().entries.some((kept) => kept.event.rollId === entry.event.rollId))
          return;
        set({ entries: [...get().entries, storableOf(entry)].slice(-DICE_HISTORY_LIMIT) });
        writeStored(deps, get().entries);
        for (const listener of listeners) listener(entry);
      },
      expireChoices: (nowMs) => replace(withExpiredChoices(get().entries, nowMs)),
      clear: () => {
        set({ entries: [] });
        removeStored(deps);
      },
      onNewEntry: (listener) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    };
  });
}

/** React view of a slice of one table's dice history.
 *
 *  Example: `const entries = useDiceHistory(table.dice, (state) => state.entries)` */
export function useDiceHistory<T>(
  store: StoreApi<DiceHistoryStore>,
  selector: (state: DiceHistoryStore) => T,
): T {
  return useStore(store, selector);
}

function entryOf(
  update: TableSessionUpdate,
  receivedAtMs: number,
  campaignId: string,
): DiceHistoryEntry | null {
  if (update.kind !== 'diceRolled' && update.kind !== 'diceRolledSecretly') return null;
  if (update.event.campaignId !== campaignId) return null;
  const revealAtMs = receivedAtMs + update.event.settlesInMs;
  if (update.kind === 'diceRolled') {
    return { kind: 'rolled', event: update.event, receivedAtMs, revealAtMs };
  }
  return { kind: 'secret', event: update.event, receivedAtMs, revealAtMs };
}

// The throw is only for the replay as it arrives: its frames would fill the storage quota, and
// 200 of them kept in memory would weigh megabytes for a session that never replays them.
function storableOf(entry: DiceHistoryEntry): DiceHistoryEntry {
  if (entry.kind === 'secret') return entry;
  const parts = entry.event.parts.map((part) => ({
    ...part,
    dice: part.dice.map(withoutModel),
  }));
  return { ...entry, event: { ...entry.event, throw: null, parts } };
}

function withoutModel(die: RolledDieDto): RolledDieDto {
  const kept = { ...die };
  delete kept.model;
  return kept;
}

function withChosen(
  entries: readonly DiceHistoryEntry[],
  chosen: DiceChosenDto,
  campaignId: string,
): readonly DiceHistoryEntry[] {
  if (chosen.campaignId !== campaignId) return entries;
  const index = entries.findIndex(
    (entry) => entry.kind === 'rolled' && entry.event.rollId === chosen.rollId,
  );
  const entry = entries[index];
  if (entry?.kind !== 'rolled') return entries;
  const parts = entry.event.parts.map((part, at) => withTally(part, chosen.parts[at]));
  const closed = { ...entry, event: { ...entry.event, parts, choice: null } };
  return entries.map((kept, at) => (at === index ? closed : kept));
}

// A part the choice names as `null` has no custom dice: it keeps no tally at all.
function withTally(part: RolledPartDto, chosen: DiceChoicePartsDto[number] | undefined) {
  if (!chosen) return part;
  if (chosen.tally) return { ...part, tally: chosen.tally };
  const withoutTally = { ...part };
  delete withoutTally.tally;
  return withoutTally;
}

function withExpiredChoices(
  entries: readonly DiceHistoryEntry[],
  nowMs: number,
): readonly DiceHistoryEntry[] {
  const isExpired = (entry: DiceHistoryEntry): boolean =>
    entry.kind === 'rolled' &&
    !!entry.event.choice &&
    Date.parse(entry.event.choice.closesAt) <= nowMs;
  if (!entries.some(isExpired)) return entries;
  return entries.map((entry) =>
    entry.kind === 'rolled' && isExpired(entry)
      ? { ...entry, event: { ...entry.event, choice: null } }
      : entry,
  );
}

function readStored({ campaignId, storage }: DiceHistoryDeps): DiceHistoryEntry[] {
  try {
    const raw = storage.getItem(diceHistoryStorageKey(campaignId));
    if (raw === null) return [];
    const parsed = storedEntriesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function writeStored(
  { campaignId, storage }: DiceHistoryDeps,
  entries: readonly DiceHistoryEntry[],
): void {
  try {
    storage.setItem(diceHistoryStorageKey(campaignId), JSON.stringify(entries));
  } catch {
    // Keeps working in memory for this visit.
  }
}

function removeStored({ campaignId, storage }: DiceHistoryDeps): void {
  try {
    storage.removeItem(diceHistoryStorageKey(campaignId));
  } catch {
    // Nothing was stored to begin with.
  }
}
