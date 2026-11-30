import { beforeEach, describe, expect, it } from 'vitest';
import { runsOfMap } from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { QUELM, VHARN } from '../support/campaigns-api-fake';
import { ESTRADA_SCENE } from '../support/scene-tab-fixtures';
import {
  BIA_ID,
  CAIO_ID,
  exploredOf,
  fogExplorationReset,
  fogExplored,
} from '../support/exploration-fixtures';
import { VHARN_SCENE, sceneUpdated, vharnBoard } from '../support/table-session-fixtures';

type Update = Parameters<BoardStore['apply']>[0];

const explored = (event: ReturnType<typeof fogExplored>): Update => ({
  kind: 'fogExplored',
  event,
});
const reset = (event: ReturnType<typeof fogExplorationReset>): Update => ({
  kind: 'fogExplorationReset',
  event,
});
const snapshot = (overrides: Parameters<typeof vharnBoard>[0] = {}): Update => ({
  kind: 'board',
  state: vharnBoard(overrides),
});

describe('board store · explored fog', () => {
  let resyncs: number;
  let store: StoreApi<BoardStore>;

  beforeEach(() => {
    resyncs = 0;
    store = createBoardStore(VHARN.id, () => {
      resyncs += 1;
    });
  });

  function apply(...updates: Update[]): void {
    for (const update of updates) store.getState().apply(update);
  }

  function runsOf(userId: string) {
    const map = store.getState().explored.get(userId);
    return map ? runsOfMap(map) : null;
  }

  it('the snapshot brings the memory of each player of the grid', () => {
    apply(snapshot({ explored: [exploredOf(BIA_ID), exploredOf(CAIO_ID, [[1, 0, 4]])] }));

    expect(runsOf(BIA_ID)).toEqual([[0, 0, 4]]);
    expect(runsOf(CAIO_ID)).toEqual([[1, 0, 4]]);
  });

  it('fog:explored unites the runs with no version and no resync', () => {
    apply(snapshot({ explored: [exploredOf(BIA_ID)] }), explored(fogExplored([[0, 4, 4]])));

    expect(runsOf(BIA_ID)).toEqual([[0, 0, 8]]);
    expect(store.getState().board?.version).toBe(4);
    expect(resyncs).toBe(0);
  });

  it('fog:explored before the first snapshot is dropped (the snapshot brings its own)', () => {
    apply(explored(fogExplored()), snapshot());

    expect(store.getState().explored.size).toBe(0);
    expect(store.getState().held).toEqual([]);
  });

  it('fog:explored of another table keeps the very same state', () => {
    apply(snapshot());
    const before = store.getState();

    apply(explored(fogExplored(undefined, { campaignId: QUELM.id })));

    expect(store.getState()).toBe(before);
  });

  it("fog:explorationReset erases one player's memory, or everyone's with null", () => {
    apply(snapshot({ explored: [exploredOf(BIA_ID), exploredOf(CAIO_ID)] }));

    apply(reset(fogExplorationReset(BIA_ID)));
    expect([...store.getState().explored.keys()]).toEqual([CAIO_ID]);

    apply(reset(fogExplorationReset(null)));
    expect(store.getState().explored.size).toBe(0);
  });

  it('a reset of another table or another grid erases nothing', () => {
    apply(snapshot({ explored: [exploredOf(BIA_ID)] }));
    const before = store.getState().explored;

    apply(
      reset(fogExplorationReset(null, { campaignId: QUELM.id })),
      reset(fogExplorationReset(null, { sceneId: ESTRADA_SCENE.id })),
    );

    expect(store.getState().explored).toBe(before);
  });

  it('a new snapshot replaces the whole memory', () => {
    apply(
      snapshot({ explored: [exploredOf(BIA_ID)] }),
      snapshot({ explored: [exploredOf(CAIO_ID)] }),
    );

    expect([...store.getState().explored.keys()]).toEqual([CAIO_ID]);
  });

  it('a resized scene cuts each map to the new grid', () => {
    apply(snapshot({ explored: [exploredOf(BIA_ID, [[0, 0, 80]])] }));
    const scene = { ...VHARN_SCENE, widthCells: 2, heightCells: 1 };

    apply({
      kind: 'boardEvent',
      event: { type: 'sceneUpdated', payload: sceneUpdated({ version: 5, scene }) },
    });

    expect(store.getState().explored.get(BIA_ID)?.width).toBe(8);
    expect(runsOf(BIA_ID)).toEqual([[0, 0, 8]]);
  });
});
