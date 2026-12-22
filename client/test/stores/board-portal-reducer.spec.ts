import type { BoardStateDto, TokensTeleportedDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import type { BoardEvent } from '@/services/board-events';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { VHARN } from '../support/campaigns-api-fake';
import { PATROL_STARTED_AT, squarePatrol } from '../support/patrol-fixtures';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
} from '../support/portal-fixtures';
import {
  KAEL_ID,
  LYRA_ID,
  eventAt,
  groupDraggedOver,
  kael,
  lyra,
  tokenMovedAt,
  vharnBoard,
} from '../support/table-session-fixtures';

const STRANGER_ID = 'd0e1f2a3-b4c5-4d6e-9f7a-8b9c0d1e2f3a';

let resyncs: number;
let store: StoreApi<BoardStore>;

beforeEach(() => {
  resyncs = 0;
  store = createBoardStore(VHARN.id, () => {
    resyncs += 1;
  });
});

function openBoard(overrides: Partial<BoardStateDto> = {}): BoardStateDto {
  const portals = [towerStairs(), cellarHatch()];
  store.getState().apply({ kind: 'board', state: vharnBoard({ portals, ...overrides }) });
  return shown();
}

function shown(): BoardStateDto {
  const { board } = store.getState();
  if (!board) throw new Error('no board shown; expected a snapshot applied first');
  return board;
}

function receive(event: BoardEvent): void {
  store.getState().apply({ kind: 'boardEvent', event });
}

function teleportedAt(
  version: number,
  moves: TokensTeleportedDto['moves'],
  patrolPauses?: TokensTeleportedDto['patrolPauses'],
): BoardEvent {
  const pauses = patrolPauses && { patrolPauses };
  return eventAt(version, { type: 'tokensTeleported', payload: { moves, ...pauses } });
}

const KAEL_ACROSS = { tokenId: KAEL_ID, col: 12, row: 8 };

describe('the pairs of the board', () => {
  it('portal:created puts the pair after the ones already there', () => {
    openBoard({ portals: [towerStairs()] });
    receive(eventAt(5, { type: 'portalCreated', payload: { portal: cellarHatch() } }));
    expect(shown().portals).toEqual([towerStairs(), cellarHatch()]);
    expect(shown().version).toBe(5);
  });

  it('portal:updated changes only its pair: the other keeps its very object', () => {
    const before = openBoard();
    const renamed = towerStairs({ name: 'Alçapão', hidden: true });
    receive(eventAt(5, { type: 'portalUpdated', payload: { portal: renamed } }));
    expect(shown().portals).toEqual([renamed, cellarHatch()]);
    expect(shown().portals[1]).toBe(before.portals[1]);
  });

  it('portal:deleted takes only its pair away', () => {
    openBoard();
    receive(eventAt(5, { type: 'portalDeleted', payload: { portalId: TOWER_STAIRS_ID } }));
    expect(shown().portals.map(({ id }) => id)).toEqual([CELLAR_HATCH_ID]);
  });

  it.each<[string, BoardEvent]>([
    [
      'portal:updated',
      eventAt(5, { type: 'portalUpdated', payload: { portal: towerStairs({ id: STRANGER_ID }) } }),
    ],
    ['portal:deleted', eventAt(5, { type: 'portalDeleted', payload: { portalId: STRANGER_ID } })],
  ])('%s of a pair not on this board only moves the version', (_name, event) => {
    const before = openBoard();
    receive(event);
    expect(shown().portals).toBe(before.portals);
    expect(shown().version).toBe(5);
  });

  it.each<[string, BoardEvent]>([
    ['a token moving', tokenMovedAt(5, { tokenId: KAEL_ID, col: 6, row: 4 })],
    ['a crossing', teleportedAt(5, [KAEL_ACROSS])],
    ['a change hidden from this viewer', eventAt(5, { type: 'boardAdvanced', payload: {} })],
  ])('%s keeps the very array of pairs (the renderer draws none again)', (_name, event) => {
    const before = openBoard({ tokens: [kael()] });
    receive(event);
    expect(shown().version).toBe(5);
    expect(shown().portals).toBe(before.portals);
  });
});

describe('the version rule on portal events', () => {
  it.each([4, 3])('an event at version %i, not above the board (4), is ignored', (version) => {
    openBoard({ tokens: [kael()] });
    const before = store.getState();
    receive(eventAt(version, { type: 'portalDeleted', payload: { portalId: TOWER_STAIRS_ID } }));
    receive(teleportedAt(version, [KAEL_ACROSS]));
    expect(store.getState().board).toBe(before.board);
    expect(store.getState().teleports).toEqual({});
    expect(resyncs).toBe(0);
  });

  it('a gap asks the snapshot once and applies nothing meanwhile', () => {
    const before = openBoard({ tokens: [kael()] });
    receive(eventAt(6, { type: 'portalDeleted', payload: { portalId: TOWER_STAIRS_ID } }));
    receive(teleportedAt(7, [KAEL_ACROSS]));
    expect(resyncs).toBe(1);
    expect(shown()).toBe(before);
    expect(store.getState().teleports).toEqual({});
  });
});

describe('token:teleportedMany', () => {
  it('puts the tokens in their new cells and counts one crossing for each', () => {
    openBoard({ tokens: [kael(), lyra()] });
    receive(teleportedAt(5, [KAEL_ACROSS]));
    expect(shown().tokens).toEqual([kael({ col: 12, row: 8 }), lyra()]);
    expect(store.getState().teleports).toEqual({ [KAEL_ID]: 1 });
  });

  it('coming back counts again, and the counter of another token stays', () => {
    openBoard({ tokens: [kael(), lyra()] });
    receive(teleportedAt(5, [KAEL_ACROSS, { tokenId: LYRA_ID, col: 13, row: 8 }]));
    receive(teleportedAt(6, [{ tokenId: KAEL_ID, col: 5, row: 4 }]));
    expect(store.getState().teleports).toEqual({ [KAEL_ID]: 2, [LYRA_ID]: 1 });
  });

  it('token:movedMany moves the token without touching the very counters', () => {
    openBoard({ tokens: [kael()] });
    receive(teleportedAt(5, [KAEL_ACROSS]));
    const { teleports } = store.getState();
    const moves = [{ tokenId: KAEL_ID, col: 11, row: 8 }];
    receive(eventAt(6, { type: 'tokensMoved', payload: { moves } }));
    expect(shown().tokens[0]).toMatchObject({ col: 11, row: 8 });
    expect(store.getState().teleports).toBe(teleports);
  });

  it('a token this client does not know is ignored, with no counter', () => {
    openBoard({ tokens: [kael()] });
    receive(teleportedAt(5, [{ tokenId: STRANGER_ID, col: 12, row: 8 }]));
    expect(shown().tokens).toEqual([kael()]);
    expect(store.getState().teleports).toEqual({});
    expect(shown().version).toBe(5);
  });

  it('a patrolling token stops its patrol and stands at the exit, not where it paused', () => {
    const patrol = squarePatrol({ startedAt: PATROL_STARTED_AT });
    openBoard({ tokens: [kael({ patrol })] });
    const pause = { tokenId: KAEL_ID, col: 2, row: 0, facing: 90, step: 2 };
    receive(teleportedAt(5, [KAEL_ACROSS], [pause]));
    expect(shown().tokens[0]).toMatchObject({
      col: 12,
      row: 8,
      facing: 90,
      patrol: { startedAt: null, step: 2 },
    });
  });

  it('a crossing closes the drag others were seeing of that token', () => {
    openBoard({ tokens: [kael()] });
    const drag = groupDraggedOver([{ tokenId: KAEL_ID, cell: { col: 6, row: 4 } }]);
    store.getState().apply({ kind: 'tokensDragged', drag });
    expect(store.getState().dragged).toEqual({ [KAEL_ID]: { col: 6, row: 4 } });
    receive(teleportedAt(5, [KAEL_ACROSS]));
    expect(store.getState().dragged).toEqual({});
  });

  it('a crossing held by a gap counts once when the snapshot already brings it', () => {
    openBoard({ tokens: [kael()] });
    receive(teleportedAt(6, [KAEL_ACROSS]));
    openBoard({ version: 6, tokens: [kael({ col: 12, row: 8 })] });
    expect(store.getState().teleports).toEqual({ [KAEL_ID]: 1 });
  });

  it('a crossing held by a gap counts once when it applies over the snapshot', () => {
    openBoard({ tokens: [kael()] });
    receive(teleportedAt(6, [KAEL_ACROSS]));
    openBoard({ version: 5, tokens: [kael()] });
    expect(shown().tokens[0]).toMatchObject({ col: 12, row: 8 });
    expect(store.getState().teleports).toEqual({ [KAEL_ID]: 1 });
  });
});
