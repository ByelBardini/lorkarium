import type { BoardStateDto, CampaignRoleDto, SceneVisionDto } from '@lorkarium/contracts';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { useFogExploration } from '@/features/board/use-fog-exploration';
import { CELL_WORLD_SIZE } from '@/renderer/camera';
import type { FogView } from '@/renderer/fog-view';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { EXPLORE_BATCH_MS } from '@/stores/fog-exploration-flow';
import { VHARN } from '../../support/campaigns-api-fake';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  VHARN_SCENE,
  duda,
  vharnBoard,
} from '../../support/table-session-fixtures';
import { InteractionClockFake } from '../../support/interaction-clock-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';

const CELL = CELL_WORLD_SIZE;

// The fog with the cell (col, row) open: what the viewer's tokens see now.
function fogOpenAt(col: number, row: number): FogView {
  const [left, top] = [col * CELL, row * CELL];
  const square = [
    { x: left, y: top },
    { x: left + CELL, y: top },
    { x: left + CELL, y: top + CELL },
    { x: left, y: top + CELL },
  ];
  return {
    width: VHARN_SCENE.widthCells * CELL,
    height: VHARN_SCENE.heightCells * CELL,
    dim: [square],
    bright: [],
    holes: [],
    lit: { bright: [], dim: [] },
    sightLines: [],
    blockerHoles: { bright: [], dim: [] },
    walls: [],
    explored: null,
    sightKey: `${col},${row}`,
    key: `${col},${row}`,
  };
}

type Table = Readonly<{
  role: CampaignRoleDto;
  userId?: string;
  vision?: SceneVisionDto;
  rememberExplored?: boolean;
}>;

function boardOf({ role, userId, vision = 'dark', rememberExplored = true }: Table): BoardStateDto {
  const viewer = { userId: userId ?? BIA_AT_TABLE.userId, role };
  return vharnBoard({ viewer, scene: { ...VHARN_SCENE, vision, rememberExplored } });
}

describe('useFogExploration', () => {
  let commands: TableBoardCommandsFake;
  let clock: InteractionClockFake;
  let store: StoreApi<BoardStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    clock = new InteractionClockFake();
    store = createBoardStore(VHARN.id, () => undefined);
  });

  // The hook over the table given, with the fog of (2, 3), then a second.
  function explore(table: Table): void {
    store.getState().apply({ kind: 'board', state: boardOf(table) });
    const connected = (): boolean => true;
    const deps = { board: store, commands, clock, connected };
    const { rerender } = renderHook(({ fog }) => useFogExploration({ ...deps, fog }), {
      initialProps: { fog: fogOpenAt(2, 3) },
    });
    rerender({ fog: fogOpenAt(4, 3) });
    act(() => clock.advance(EXPLORE_BATCH_MS));
  }

  it('Bia, a player in a dark scene, records what her tokens see, at once and in one batch', () => {
    explore({ role: 'player' });

    expect(commands.sentAs('explore')).toHaveLength(1);
    expect(store.getState().explored.get(BIA_AT_TABLE.userId)?.width).toBe(80);
  });

  it('by daylight a player records as well', () => {
    explore({ role: 'player', vision: 'daylight' });

    expect(commands.sentAs('explore')).toHaveLength(1);
  });

  it.each<[string, Table]>([
    // A master has a fog only while previewing ("Ver como os selecionados"): this is that one.
    ['the master previewing as Lyra', { role: 'master', userId: ANA_AT_TABLE.userId }],
    ['a spectator', { role: 'spectator', userId: duda().userId }],
    ['a player with the sight off', { role: 'player', vision: 'off' }],
    ['a player where the scene forgets', { role: 'player', rememberExplored: false }],
  ])('%s records nothing', (_who, table) => {
    explore(table);

    expect(commands.sentAs('explore')).toEqual([]);
    expect(store.getState().explored.size).toBe(0);
    expect(clock.pending()).toEqual([]);
  });

  it('the scene turning forgetful while Bia looks sends what waited and stops', () => {
    store.getState().apply({ kind: 'board', state: boardOf({ role: 'player' }) });
    const deps = { board: store, commands, clock, connected: (): boolean => true };
    const { rerender } = renderHook(({ fog }) => useFogExploration({ ...deps, fog }), {
      initialProps: { fog: fogOpenAt(2, 3) },
    });
    const forgetful = boardOf({ role: 'player', rememberExplored: false });
    act(() => store.getState().apply({ kind: 'board', state: forgetful }));

    expect(commands.sentAs('explore')).toHaveLength(1);
    expect(clock.pending()).toEqual([]);
    rerender({ fog: fogOpenAt(4, 3) });
    act(() => clock.advance(EXPLORE_BATCH_MS));
    expect(commands.sentAs('explore')).toHaveLength(1);
  });

  it('with no commands (a canvas of no table) nothing is recorded', () => {
    store.getState().apply({ kind: 'board', state: boardOf({ role: 'player' }) });

    renderHook(() => useFogExploration({ board: store, clock, fog: fogOpenAt(2, 3) }));
    act(() => clock.advance(EXPLORE_BATCH_MS));

    expect(store.getState().explored.size).toBe(0);
  });
});
