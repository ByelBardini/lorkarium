import type { BoardStateDto } from '@lorkarium/contracts';
import { cell, mapWithRuns, newRunsOf, type ExploredMap } from '@lorkarium/game-core';
import { DEFAULT_DRAWING_STYLE } from '@/lib/drawing-style';
import { rasterOfView } from '@/lib/explored-raster';
import { NO_SIGHT_OUTLINES } from '@/lib/sight-geometry';
import { sightNowOf, type SightInteraction } from '@/features/board/use-board-sight';
import { buildBoardView, type BoardViewInput } from '@/renderer/board-view';
import type { FogView } from '@/renderer/fog-view';
import { stressBoardOf, stressId } from './stress-board';
import { stressExploredOf } from './stress-explored';

/** The stress scene (100 cells a side, 6400 px) the explored fog is measured on. */
export const STRESS_BOARD = stressBoardOf();
const NO_PLAYERS: readonly string[] = [];
const IDLE: SightInteraction = {
  sightPreview: false,
  selectedTokenIds: [],
  drag: null,
  preview: [],
  facingPreview: {},
};
const EYE_ID = stressId(1, 0);
const STEPS = [0, 1] as const;

/** What the board view reads on the stress scene with the viewer's eye at `eyeColumn` (row 2) and
 *  `explored` as the memory.
 *
 *  Example: `buildBoardView(stressFogInputOf(STRESS_BOARD, 3, explored))` */
export function stressFogInputOf(
  board: BoardStateDto,
  eyeColumn: number,
  explored: ExploredMap,
): BoardViewInput {
  const dragged = { [EYE_ID]: cell(eyeColumn, 2) };
  const sight = sightNowOf({ board, dragged }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
  const viewer = { userId: board.viewer.userId, isMaster: false };
  const { scene, tokens, drawings, effectAreas, walls, lights } = board;
  return {
    ...{ scene, tokens, drawings, effectAreas, walls, lights, viewer, sight, dragged, ruler: null },
    ...{ localGridVisible: true, selectedTokenIds: [], activeLayer: 'tokens', tool: 'select' },
    ...{ canChooseLayer: false, preview: [], facingPreview: {}, resizePreview: {}, drag: null },
    ...{ readOnly: false, currentTokenIds: [], selectedDrawingIds: [], drawingPreview: [] },
    ...{ drawingStyle: DEFAULT_DRAWING_STYLE, sightOutlines: NO_SIGHT_OUTLINES, explored },
  };
}

function stressFogAt(eyeColumn: number, explored: ExploredMap): FogView {
  const fog = buildBoardView(stressFogInputOf(STRESS_BOARD, eyeColumn, explored)).fog;
  if (!fog) throw new Error(`expected the fog of the stress scene, got ${String(fog)}`);
  return fog;
}

/** A step of the eye with a memory of `fraction` of the dungeon: the fog with the eye at column 2
 *  and 3 of its room (`fogs`), the raster of each sight, the memory grown by it and the fog over
 *  the grown memory (`grownFogs`). */
export type StressFogStep = Readonly<{
  explored: ExploredMap;
  fogs: readonly FogView[];
  rasters: readonly ExploredMap[];
  grown: readonly ExploredMap[];
  grownFogs: readonly FogView[];
}>;

/** The step of the eye on the stress scene with a memory of `fraction` (0–1) of the dungeon.
 *
 *  Example: `const { fogs, grownFogs } = stressFogStepOf(0.1)` */
export function stressFogStepOf(fraction: number): StressFogStep {
  const explored = stressExploredOf(fraction);
  const fogs = STEPS.map((step) => stressFogAt(2 + step, explored));
  const rasters = fogs.map((fog) => rasterOfView(fog));
  const grown = rasters.map((raster) => mapWithRuns(explored, newRunsOf(explored, raster)));
  const grownFogs = STEPS.map((step) => stressFogAt(2 + step, grown[step] ?? explored));
  return { explored, fogs, rasters, grown, grownFogs };
}
