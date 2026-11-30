import type { BoardStateDto, BoardViewerDto, SceneVisionDto } from '@lorkarium/contracts';
import {
  exploredMapOf,
  isExplored,
  mapWithRuns,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { boardSightOf } from '@/lib/board-sight';
import { shownExploredOf } from '@/lib/shown-explored';
import type { ExploredState } from '@/stores/explored-reducer';
import { BIA_ID, CAIO_ID } from '../support/exploration-fixtures';
import {
  ANA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  VHARN_SCENE,
  kael,
  lyra,
  vharnBoard,
} from '../support/table-session-fixtures';

const BIA_SAW: ExploredMap = mapOf([[0, 0, 4]]);
const CAIO_SAW: ExploredMap = mapOf([[8, 0, 4]]);
const EXPLORED: ExploredState = new Map([
  [BIA_ID, BIA_SAW],
  [CAIO_ID, CAIO_SAW],
]);
const BIA: BoardViewerDto = { userId: BIA_ID, role: 'player' };
const ANA: BoardViewerDto = { userId: ANA_AT_TABLE.userId, role: 'master' };
const DUDA: BoardViewerDto = { userId: '9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f', role: 'spectator' };
// Lyra is Bia's, Kael is Caio's.
const TOKENS = [lyra(), kael({ controllerIds: [CAIO_ID] })];

function mapOf(runs: readonly ExploredRun[]): ExploredMap {
  return mapWithRuns(exploredMapOf(VHARN_SCENE.widthCells, VHARN_SCENE.heightCells), runs);
}

type Case = Readonly<{
  viewer: BoardViewerDto;
  vision?: SceneVisionDto;
  rememberExplored?: boolean;
  previewEyeIds?: readonly string[] | null;
  explored?: ExploredState;
}>;

function boardOf({ viewer, vision = 'dark', rememberExplored = true }: Case): BoardStateDto {
  const scene = { ...VHARN_SCENE, vision, rememberExplored };
  return vharnBoard({ viewer, scene, tokens: TOKENS });
}

function shownFor(input: Case): ExploredMap | null {
  const board = boardOf(input);
  const playerIds = [BIA_ID, CAIO_ID];
  const sight = boardSightOf(board, { previewEyeIds: input.previewEyeIds ?? null, playerIds });
  const { viewer, scene, tokens } = board;
  return shownExploredOf({ explored: input.explored ?? EXPLORED, viewer, scene, sight, tokens });
}

// Bia saw the first cell (subcell 0, 0); Caio saw the cell two rows down (subcell 0, 8).
function seenCells(map: ExploredMap | null): readonly string[] {
  if (!map) return [];
  return [isExplored(map, 0, 0) ? 'bia' : '', isExplored(map, 0, 8) ? 'caio' : ''].filter(Boolean);
}

describe('shownExploredOf: each viewer shows the right memory', () => {
  it("Bia sees her own map, not Caio's", () => {
    expect(shownFor({ viewer: BIA })).toBe(BIA_SAW);
  });

  it("Bia who explored nothing yet shows nothing, not Caio's map", () => {
    expect(shownFor({ viewer: BIA, explored: new Map([[CAIO_ID, CAIO_SAW]]) })).toBeNull();
  });

  it("Ana previewing a token of Bia's and one of Caio's sees the union of both", () => {
    const shown = shownFor({ viewer: ANA, previewEyeIds: [LYRA_ID, KAEL_ID] });

    expect(seenCells(shown)).toEqual(['bia', 'caio']);
  });

  it("Ana previewing only Bia's token sees Bia's map alone", () => {
    expect(shownFor({ viewer: ANA, previewEyeIds: [LYRA_ID] })).toBe(BIA_SAW);
  });

  it('Ana without the preview shows nothing (she sees the whole map)', () => {
    expect(shownFor({ viewer: ANA })).toBeNull();
  });

  it('Ana previewing with nothing selected shows nothing', () => {
    expect(shownFor({ viewer: ANA, previewEyeIds: [] })).toBeNull();
  });

  it('a spectator sees the sum of every player', () => {
    expect(seenCells(shownFor({ viewer: DUDA }))).toEqual(['bia', 'caio']);
  });

  it('a scene with vision off shows nothing', () => {
    expect(shownFor({ viewer: BIA, vision: 'off' })).toBeNull();
  });

  it('a scene that does not remember what was seen shows nothing', () => {
    expect(shownFor({ viewer: BIA, rememberExplored: false })).toBeNull();
    expect(shownFor({ viewer: DUDA, rememberExplored: false })).toBeNull();
  });

  it('the same input gives back the same instance of the union', () => {
    const first = shownFor({ viewer: DUDA });

    expect(shownFor({ viewer: DUDA })).toBe(first);
    expect(shownFor({ viewer: ANA, previewEyeIds: [LYRA_ID, KAEL_ID] })).toBe(first);
  });

  it('a new memory of the same players makes a new union', () => {
    const first = shownFor({ viewer: DUDA });
    const later = new Map([...EXPLORED, [BIA_ID, mapOf([[0, 0, 8]])]]);

    const second = shownFor({ viewer: DUDA, explored: later });

    expect(second).not.toBe(first);
    expect(second && isExplored(second, 7, 0)).toBe(true);
  });
});
