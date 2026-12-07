import type { CustomDiceCatalogDto } from '@lorkarium/contracts';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { CustomDiceApi, CustomDiceFailure } from '@/services/custom-dice-api';
import type { CustomDiceEvents } from '@/services/custom-dice-events';

export type CustomDiceStatus = 'idle' | 'loading' | 'ready' | 'failed';

export type CustomDiceStore = Readonly<{
  status: CustomDiceStatus;
  /** The table's symbols and dice as last confirmed; empty until the first `load` or event. */
  catalog: CustomDiceCatalogDto;
  /** Why the last `load` failed; `null` once a list arrives. */
  failure: CustomDiceFailure | null;
  /** Reads the catalog again; an answer that a `customDice:changed` overtook is dropped. */
  load: () => Promise<void>;
}>;

/** Where one table's catalog comes from: the REST list and the table's realtime event. */
export type CustomDiceSources = Readonly<{ api: CustomDiceApi; events: CustomDiceEvents }>;

const EMPTY_CATALOG: CustomDiceCatalogDto = { symbols: [], dice: [] };

// One store per table, shared by the "Dados" tab, the "Dados da mesa" page and the sheet bridge.
// Keyed by the injected sources, so each test starts empty.
const STORES = new WeakMap<CustomDiceSources, Map<string, StoreApi<CustomDiceStore>>>();

/** The custom dice of one table, the same store for every screen that shows them; it follows
 *  `customDice:changed` from the moment it is first asked for.
 *
 *  Example: `await customDiceStoreOf({ api, events }, campaignId).getState().load()` */
export function customDiceStoreOf(
  sources: CustomDiceSources,
  campaignId: string,
): StoreApi<CustomDiceStore> {
  const byTable = STORES.get(sources) ?? new Map<string, StoreApi<CustomDiceStore>>();
  STORES.set(sources, byTable);
  const known = byTable.get(campaignId);
  if (known) return known;
  const created = createCustomDiceStore(sources, campaignId);
  byTable.set(campaignId, created);
  return created;
}

/** A selector over one table's custom dice.
 *
 *  Example: `const dice = useCustomDice(store, (state) => state.catalog.dice)` */
export function useCustomDice<T>(
  store: StoreApi<CustomDiceStore>,
  selector: (state: CustomDiceStore) => T,
): T {
  return useStore(store, selector);
}

function createCustomDiceStore(
  { api, events }: CustomDiceSources,
  campaignId: string,
): StoreApi<CustomDiceStore> {
  // Bumped by every event: a list asked before the latest one answers an older catalog.
  let changes = 0;
  const store = createStore<CustomDiceStore>()((set) => ({
    status: 'idle',
    catalog: EMPTY_CATALOG,
    failure: null,
    load: async () => {
      const askedAt = changes;
      set({ status: 'loading' });
      const result = await api.list(campaignId);
      if (askedAt !== changes) return;
      if (!result.ok) return set({ status: 'failed', failure: result.failure });
      set({ status: 'ready', catalog: result.value, failure: null });
    },
  }));
  events.onChanged(campaignId, (catalog) => {
    changes += 1;
    store.setState({ status: 'ready', catalog, failure: null });
  });
  return store;
}
