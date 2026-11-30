import type { ExploredRunDto } from '@lorkarium/contracts';
import { runsOfMap } from '@lorkarium/game-core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { CELL_WORLD_SIZE, type Point } from '@/renderer/camera';
import type { FogView } from '@/renderer/fog-view';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import {
  EXPLORE_BATCH_MS,
  createFogExplorationFlow,
  type FogExplorationFlow,
} from '@/stores/fog-exploration-flow';
import { VHARN } from '../support/campaigns-api-fake';
import { BIA_ID, exploredOf } from '../support/exploration-fixtures';
import { InteractionClockFake } from '../support/interaction-clock-fake';
import { TableBoardCommandsFake } from '../support/table-board-commands-fake';
import { VHARN_GRID, VHARN_SCENE, vharnBoard } from '../support/table-session-fixtures';

const CELL = CELL_WORLD_SIZE;
// The 16 subcells of the cell (col, row), as runs.
const cellRuns = (col: number, row: number): ExploredRunDto[] =>
  [0, 1, 2, 3].map((line): ExploredRunDto => [row * 4 + line, col * 4, 4]);

function squareAt(col: number, row: number): Point[] {
  const [left, top] = [col * CELL, row * CELL];
  return [
    { x: left, y: top },
    { x: left + CELL, y: top },
    { x: left + CELL, y: top + CELL },
    { x: left, y: top + CELL },
  ];
}

// Bia's fog with the cells given open (dim), in a dark 20 × 12 VHARN.
function fogOpen(...cells: readonly (readonly [number, number])[]): FogView {
  return {
    width: VHARN_SCENE.widthCells * CELL,
    height: VHARN_SCENE.heightCells * CELL,
    dim: cells.map(([col, row]) => squareAt(col, row)),
    bright: [],
    holes: [],
    lit: { bright: [], dim: [] },
    sightLines: [],
    blockerHoles: { bright: [], dim: [] },
    walls: [],
    explored: null,
    sightKey: JSON.stringify(cells),
    key: JSON.stringify(cells),
  };
}

// Lets the acks of the fake (resolved promises) reach the flow.
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('createFogExplorationFlow', () => {
  let commands: TableBoardCommandsFake;
  let clock: InteractionClockFake;
  let store: StoreApi<BoardStore>;
  let online: boolean;
  let flow: FogExplorationFlow;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    clock = new InteractionClockFake();
    online = true;
    store = createBoardStore(VHARN.id, () => undefined);
    const viewer = { userId: BIA_ID, role: 'player' as const };
    const scene = { ...VHARN_SCENE, vision: 'dark' as const };
    store.getState().apply({ kind: 'board', state: vharnBoard({ viewer, scene }) });
    const connected = (): boolean => online;
    flow = createFogExplorationFlow({
      commands,
      clock,
      store,
      scope: VHARN_GRID,
      userId: BIA_ID,
      connected,
    });
  });

  function biaRuns(): number[][] {
    const map = store.getState().explored.get(BIA_ID);
    return map ? runsOfMap(map).map((run) => [...run]) : [];
  }

  function exploreRuns(): unknown[] {
    return commands.sentAs('explore').map(({ fields }) => (fields as { runs: unknown }).runs);
  }

  it('two views 300 ms apart go out as one explore, a second after the first, with both', () => {
    flow.see(fogOpen([2, 3]));
    clock.advance(300);
    flow.see(fogOpen([2, 3], [5, 1]));
    clock.advance(EXPLORE_BATCH_MS - 301);

    expect(commands.sentAs('explore')).toEqual([]);
    clock.advance(1);
    expect(commands.sentAs('explore')).toEqual([
      { name: 'explore', ...VHARN_GRID, fields: { runs: [...cellRuns(5, 1), ...cellRuns(2, 3)] } },
    ]);
  });

  it('the memory is in the store at once, before any command goes or answers', () => {
    commands.hold();
    flow.see(fogOpen([2, 3]));

    expect(biaRuns()).toEqual(cellRuns(2, 3));
    clock.advance(EXPLORE_BATCH_MS);
    expect(commands.sentAs('explore')).toHaveLength(1);
    expect(biaRuns()).toEqual(cellRuns(2, 3));
  });

  it('a view with nothing new sends nothing: neither one already sent nor one the snapshot had', async () => {
    flow.see(fogOpen([2, 3]));
    clock.advance(EXPLORE_BATCH_MS);
    await settle();
    flow.see(fogOpen([2, 3]));
    const snapshot = vharnBoard({
      viewer: { userId: BIA_ID, role: 'player' },
      explored: [exploredOf(BIA_ID, [...cellRuns(2, 3), ...cellRuns(9, 9)])],
    });
    store.getState().apply({ kind: 'board', state: snapshot });
    flow.see(fogOpen([9, 9]));
    clock.advance(EXPLORE_BATCH_MS * 3);

    expect(commands.sentAs('explore')).toHaveLength(1);
    expect(clock.pending()).toEqual([]);
  });

  it('a refused batch is kept and goes again with the next one', async () => {
    commands.answerWith({ ok: false, failure: 'rate_limited' });
    flow.see(fogOpen([2, 3]));
    clock.advance(EXPLORE_BATCH_MS);
    await settle();
    commands.answerWith({ ok: true, version: 1 });
    flow.see(fogOpen([2, 3], [5, 1]));
    clock.advance(EXPLORE_BATCH_MS);

    expect(exploreRuns()).toEqual([cellRuns(2, 3), [...cellRuns(5, 1), ...cellRuns(2, 3)]]);
  });

  it('with no connection nothing goes out and the new is kept for when there is one', () => {
    online = false;
    flow.see(fogOpen([2, 3]));
    clock.advance(EXPLORE_BATCH_MS * 2);

    expect(commands.sentAs('explore')).toEqual([]);
    expect(biaRuns()).toEqual(cellRuns(2, 3));
    online = true;
    flow.see(fogOpen([2, 3], [5, 1]));
    clock.advance(EXPLORE_BATCH_MS);
    expect(exploreRuns()).toEqual([[...cellRuns(5, 1), ...cellRuns(2, 3)]]);
  });

  it('stopping sends what waits at once and nothing after', () => {
    flow.see(fogOpen([2, 3]));
    flow.stop();

    expect(exploreRuns()).toEqual([cellRuns(2, 3)]);
    flow.see(fogOpen([5, 1]));
    clock.advance(EXPLORE_BATCH_MS);
    expect(commands.sentAs('explore')).toHaveLength(1);
    expect(clock.pending()).toEqual([]);
  });
});
