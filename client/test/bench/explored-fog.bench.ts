import { mapWithRuns, newRunsOf } from '@lorkarium/game-core';
import { test } from 'vitest';
import { rasterOfView } from '@/lib/explored-raster';
import { buildBoardView } from '@/renderer/board-view';
import { exploredKnownAreaOf, KnownAreaMemory } from '@/renderer/explored-known-area';
import { PixiFogLayer } from '@/renderer/pixi-fog-layer';
import { blurredTexelsOf, FogRendererFake } from '../support/fog-renderer-fake';
import {
  STRESS_BOARD,
  stressFogInputOf,
  stressFogStepOf,
  type StressFogStep,
} from '../support/stress-fog';

// What a step of the viewer's eye costs the explored fog on the stress scene, with a memory of
// 10% and of 80% of the dungeon: the raster of the new sight, the memory growing by it, the known
// area of the player's wall lines, the view, and the bakes of the fog sheets.
type Memory = StressFogStep & Readonly<{ label: string }>;

function memoryOf(label: string, fraction: number): Memory {
  return { label, ...stressFogStepOf(fraction) };
}

let step = 0;
function nextStep(): 0 | 1 {
  step = (step + 1) % 2;
  return step === 0 ? 0 : 1;
}

/** What the GPU would draw per step, the cost node does not measure: the bakes and the texels the
 *  fade blurs (its `filterArea` inside the texture, at the texture's reduced resolution). */
function perStepOf(renderer: FogRendererFake, steps: number): string {
  const blurred = renderer.bakes.reduce((sum, bake) => sum + blurredTexelsOf(bake), 0);
  const passes = renderer.bakes.reduce((sum, bake) => sum + (bake.blurQuality ?? 0), 0);
  const per = (count: number) => count / Math.max(steps, 1);
  return `${per(renderer.bakes.length)} bakes, ${per(blurred)} blurred texels (${per(passes)} blur passes)`;
}

function benchMemory(memory: Memory): void {
  const { label, explored, fogs, rasters, grown, grownFogs } = memory;
  const walls = fogs[0]?.walls ?? [];
  const renderer = new FogRendererFake();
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
    if (before) layer.sync(before, new FogRendererFake());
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
        buildBoardView(stressFogInputOf(STRESS_BOARD, 2 + at, grown[at] ?? explored));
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
    console.log(`${label}: per step ${perStepOf(renderer, syncs)}`);
  });
}

benchMemory(memoryOf('10%', 0.1));
benchMemory(memoryOf('80%', 0.8));
