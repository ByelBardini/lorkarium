import type { TokenPhaseImagesChangedDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand';
import type { BoardEvent } from '@/services/board-events';
import { applyBoardEvent } from '@/stores/board-reducer';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { vharnEventBase } from '../support/drawing-fixtures';
import { VHARN } from '../support/campaigns-api-fake';
import { KAEL_ID, LYRA_ID, kael, lyra, vharnBoard } from '../support/table-session-fixtures';

const HURT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';
const GHOST_ID = '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b';

function phaseImagesAt(
  version: number,
  changes: TokenPhaseImagesChangedDto['changes'],
): BoardEvent {
  return { type: 'tokenPhaseImagesChanged', payload: { ...vharnEventBase(version), changes } };
}

describe('applyBoardEvent, token:phaseImagesChanged', () => {
  it('Lyra takes the image of her phase; Kael, not in the event, stays as he was', () => {
    const board = vharnBoard({ tokens: [lyra(), kael()] });

    const next = applyBoardEvent(
      board,
      phaseImagesAt(5, [{ tokenId: LYRA_ID, phaseImageAssetId: HURT_ID }]),
    );

    expect(next.tokens[0]?.phaseImageAssetId).toBe(HURT_ID);
    expect(next.tokens[1]).toBe(board.tokens[1]);
  });

  it('back to the usual art: null clears the image of the phase', () => {
    const board = vharnBoard({ tokens: [lyra({ phaseImageAssetId: HURT_ID })] });

    const next = applyBoardEvent(
      board,
      phaseImagesAt(5, [{ tokenId: LYRA_ID, phaseImageAssetId: null }]),
    );

    expect(next.tokens[0]?.phaseImageAssetId).toBeNull();
  });

  it('a token that is not on the grid is skipped', () => {
    const board = vharnBoard({ tokens: [lyra()] });

    const next = applyBoardEvent(
      board,
      phaseImagesAt(5, [{ tokenId: GHOST_ID, phaseImageAssetId: HURT_ID }]),
    );

    expect(next.tokens).toEqual(board.tokens);
  });
});

describe('board store, token:phaseImagesChanged', () => {
  let resyncs: number;
  let store: StoreApi<BoardStore>;

  beforeEach(() => {
    resyncs = 0;
    store = createBoardStore(VHARN.id, () => {
      resyncs += 1;
    });
    store.getState().apply({ kind: 'board', state: vharnBoard({ tokens: [lyra(), kael()] }) });
  });

  function receive(event: BoardEvent): void {
    store.getState().apply({ kind: 'boardEvent', event });
  }

  it('at the version of the board (it follows the write that made it) the image applies', () => {
    receive(phaseImagesAt(4, [{ tokenId: LYRA_ID, phaseImageAssetId: HURT_ID }]));

    expect(store.getState().board?.tokens[0]?.phaseImageAssetId).toBe(HURT_ID);
    expect(store.getState().board?.version).toBe(4);
  });

  it('below the version of the board it is stale and is ignored', () => {
    receive(phaseImagesAt(3, [{ tokenId: LYRA_ID, phaseImageAssetId: HURT_ID }]));

    expect(store.getState().board?.tokens[0]?.phaseImageAssetId).toBeNull();
    expect(resyncs).toBe(0);
  });

  it('two versions ahead is a gap like any event: held, and one resync asked', () => {
    receive(phaseImagesAt(6, [{ tokenId: KAEL_ID, phaseImageAssetId: HURT_ID }]));

    expect(store.getState().board?.tokens[1]?.phaseImageAssetId).toBeNull();
    expect(resyncs).toBe(1);
  });
});
