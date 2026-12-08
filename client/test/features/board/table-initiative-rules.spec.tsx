import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RoomContexts } from '@/features/board/room-contexts';
import {
  useRoomInitiativeRules,
  useTableInitiativeRules,
} from '@/features/board/table-initiative-rules';
import { createOpenTablesStore } from '@/stores/open-tables-store';
import { createSightOutlineStore } from '@/stores/sight-outline-store';
import { AssetOutlineApiFake } from '../../support/asset-outline-api-fake';
import { ANA } from '../../support/auth-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { StorageFake } from '../../support/storage-fake';
import { tabInteractions } from '../../support/tab-interactions';
import { TableSessionApiFake } from '../../support/table-session-api-fake';
import { vharnRenamed } from '../../support/table-session-fixtures';

const NO_KEYS = { create: false, delete: false };

function openVharn() {
  const api = new TableSessionApiFake();
  const store = createOpenTablesStore({
    api,
    storage: new StorageFake(),
    createInteraction: tabInteractions(),
  });
  store.getState().restore(ANA.id);
  store.getState().open({ campaignId: VHARN.id, name: 'Vharn' });
  return { api, store };
}

function rulesChangedTo(playersRollInitiative: boolean, initiativeFormula: string) {
  const event = vharnRenamed();
  return {
    kind: 'campaignUpdated' as const,
    event: { ...event, campaign: { ...event.campaign, playersRollInitiative, initiativeFormula } },
  };
}

describe('useTableInitiativeRules', () => {
  it('outside a room: players do not roll, the formula is 1d20', () => {
    const { result } = renderHook(() => useTableInitiativeRules());

    expect(result.current).toEqual({ playersRoll: false, formula: '1d20' });
  });

  it('inside the room: the rules the room gives', () => {
    const sightOutlines = createSightOutlineStore(new AssetOutlineApiFake());
    const rules = { playersRoll: true, formula: '2d6' };
    const { result } = renderHook(() => useTableInitiativeRules(), {
      wrapper: ({ children }) => (
        <RoomContexts
          players={[]}
          tokenKeys={NO_KEYS}
          initiativeRules={rules}
          sightOutlines={sightOutlines}
        >
          {children}
        </RoomContexts>
      ),
    });

    expect(result.current).toEqual(rules);
  });
});

describe('useRoomInitiativeRules', () => {
  it('before any campaignUpdated the route’s campaign answers', () => {
    const { store } = openVharn();
    const campaign = { ...VHARN, playersRollInitiative: true, initiativeFormula: '1d12' };

    const { result } = renderHook(() => useRoomInitiativeRules(store, campaign));

    expect(result.current).toEqual({ playersRoll: true, formula: '1d12' });
  });

  it('a campaignUpdated switching the rule on changes the rules of the room', () => {
    const { api, store } = openVharn();
    const { result } = renderHook(() => useRoomInitiativeRules(store, VHARN));
    expect(result.current).toEqual({ playersRoll: false, formula: '1d20' });

    act(() => api.emit(rulesChangedTo(true, '1d20+2')));

    expect(result.current).toEqual({ playersRoll: true, formula: '1d20+2' });
  });

  it('a campaignUpdated that keeps the rules keeps the same object (no re-render below)', () => {
    const { api, store } = openVharn();
    act(() => api.emit(rulesChangedTo(true, '2d6')));
    const { result } = renderHook(() => useRoomInitiativeRules(store, VHARN));
    const before = result.current;

    act(() => api.emit({ ...rulesChangedTo(true, '2d6') }));

    expect(result.current).toBe(before);
  });
});
