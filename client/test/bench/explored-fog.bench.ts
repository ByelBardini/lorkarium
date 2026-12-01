import type { BoardStateDto } from '@lorkarium/contracts';
import { cell, mapWithRuns, newRunsOf, type ExploredMap } from '@lorkarium/game-core';
import type { Container, Rectangle, RenderTexture } from 'pixi.js';
import { test } from 'vitest';
import { DEFAULT_DRAWING_STYLE } from '@/lib/drawing-style';
import { rasterOfView } from '@/lib/explored-raster';
import { NO_SIGHT_OUTLINES } from '@/lib/sight-geometry';
import { sightNowOf, type SightInteraction } from '@/features/board/use-board-sight';
import { buildBoardView, type BoardViewInput } from '@/renderer/board-view';
import { exploredKnownAreaOf, KnownAreaMemory } from '@/renderer/explored-known-area';
import type { FogView } from '@/renderer/fog-view';
import { PixiFogLayer, type FogRenderer } from '@/renderer/pixi-fog-layer';
import { stressBoardOf, stressId } from '../support/stress-board';
import { stressExploredOf } from '../support/stress-explored';

// What a step of the viewer's eye costs the explored fog on the stress scene, with a memory of
// 10% and of 80% of the dungeon: the raster of the new sight, the memory growing by it, the known
// area of the player's wall lines, the view, and the bakes of the fog sheets.
const BOARD = stressBoardOf();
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

function inputOf(board: BoardStateDto, eyeColumn: number, explored: ExploredMap): BoardViewInput {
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

function fogAt(eyeColumn: number, explored: ExploredMap): FogView {
  const fog = buildBoardView(inputOf(BOARD, eyeColumn, explored)).fog;
  if (!fog) throw new Error(`expected the fog of the stress scene, got ${String(fog)}`);
  return fog;
}

/** Sums what the GPU would draw: the texels each bake blurs with the fade (its `filterArea` inside
 *  the texture, or the whole texture without one), the cost node does not measure. */
class TexelCountingRenderer implements FogRenderer {
  readonly backBuffer = { useBackBuffer: false };
  blurredTexels = 0;
  bakes = 0;

  render({ container, target }: Readonly<{ container: Container; target: RenderTexture }>): void {
    this.bakes += 1;
    const openings = container.getChildByLabel('fog-openings', true);
    const filters = openings?.filters;
    if (!openings || !Array.isArray(filters) || filters.length === 0) return;
    this.blurredTexels += blurredTexelsOf(openings.filterArea, target);
  }
}

function blurredTexelsOf(area: Rectangle | undefined, target: RenderTexture): number {
  const { pixelWidth, pixelHeight, resolution } = target.source;
  if (!area) return pixelWidth * pixelHeight;
  const width = Math.min(area.right, target.width) - Math.max(area.left, 0);
  const height = Math.min(area.bottom, target.height) - Math.max(area.top, 0);
  return Math.max(width, 0) * Math.max(height, 0) * resolution ** 2;
}

type Memory = Readonly<{
  label: string;
  explored: ExploredMap;
  fogs: readonly FogView[];
  rasters: readonly ExploredMap[];
  grown: readonly ExploredMap[];
  grownFogs: readonly FogView[];
}>;

// The eye at column 2 and 3 of its room; the memory grows by what it sees at each.
function memoryOf(label: string, fraction: number): Memory {
  const explored = stressExploredOf(fraction);
  const fogs = STEPS.map((step) => fogAt(2 + step, explored));
  const rasters = fogs.map((fog) => rasterOfView(fog));
  const grown = rasters.map((raster) => mapWithRuns(explored, newRunsOf(explored, raster)));
  const grownFogs = STEPS.map((step) => fogAt(2 + step, grown[step] ?? explored));
  return { label, explored, fogs, rasters, grown, grownFogs };
}

let step = 0;
function nextStep(): 0 | 1 {
  step = (step + 1) % 2;
  return step === 0 ? 0 : 1;
}

function benchMemory(memory: Memory): void {
  const { label, explored, fogs, rasters, grown, grownFogs } = memory;
  const walls = fogs[0]?.walls ?? [];
  const renderer = new TexelCountingRenderer();
  let syncs = 0;
  let known = new KnownAreaMemory();
  // Untimed: a memory that knows the explored map before the step, so the timed call is the
  // incremental one (never the whole map again).
  const knownBeforeTheStep = () => {
    known = new KnownAreaMemory();
    known.of(explored, walls);
  };
  let layer = new PixiFogLayer();
  // Untimed: a fog that already baked the eye at column 2 with the memory before the step, so
  // every timed call is the same real step (never a repeat of the last key, never a map that lost
  // subcells).
  const fogBeforeTheStep = () => {
    layer.destroy();
    layer = new PixiFogLayer();
    const before = fogs[0];
    if (before) layer.sync(before, new TexelCountingRenderer());
    layer.knownArea(1);
  };
  test(`explored fog at ${label}`, { timeout: 300_000 }, async ({ bench }) => {
    await bench.compare(
      bench(`${label}: rasterOfView of a new sight`, () => {
        const fog = fogs[nextStep()];
        if (fog) rasterOfView(fog);
      }),
      bench(`${label}: newRunsOf + mapWithRuns of the step`, () => {
        const raster = rasters[nextStep()] ?? explored;
        mapWithRuns(explored, newRunsOf(explored, raster));
      }),
      bench(`${label}: exploredKnownAreaOf of the whole map`, () => {
        exploredKnownAreaOf(grown[nextStep()] ?? explored, walls);
      }),
      bench(`${label}: KnownAreaMemory of the step`, { beforeEach: knownBeforeTheStep }, () => {
        known.of(grown[nextStep()] ?? explored, walls);
      }),
      bench(`${label}: sightNowOf + buildBoardView, the eye walks and the memory grows`, () => {
        const at = nextStep();
        buildBoardView(inputOf(BOARD, 2 + at, grown[at] ?? explored));
      }),
      bench(
        `${label}: the eye walks a cell, then the memory grows: the fog bakes its sheets and the known area`,
        { beforeEach: fogBeforeTheStep },
        () => {
          const [sight, grownFog] = [fogs[1], grownFogs[1]];
          if (!sight || !grownFog) return;
          layer.sync(sight, renderer);
          layer.knownArea(1);
          layer.sync(grownFog, renderer);
          layer.knownArea(1);
          syncs += 1;
        },
      ),
      { time: 500, iterations: 20 },
    );
    const steps = Math.max(syncs, 1);
    const perStep = {
      bakes: renderer.bakes / steps,
      blurredTexels: renderer.blurredTexels / steps,
    };
    console.log(
      `${label}: per step ${perStep.bakes} bakes, ${perStep.blurredTexels} blurred texels`,
    );
  });
}

benchMemory(memoryOf('10%', 0.1));
benchMemory(memoryOf('80%', 0.8));
