import { exploredMapOf, mapWithRuns } from '@lorkarium/game-core';
import { Texture, type Container, type Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { FogRect } from '@/renderer/fog-view';
import { PixiFogLayer } from '@/renderer/pixi-fog-layer';
import {
  BackBufferRendererFake,
  FogRendererFake,
  filtersUnder,
  fogPartOf,
  fogSheetsOf as sheetsOf,
  fogViewOf as fogOf,
  grown,
  masksUnder,
  lastBakeInto,
  type FogBake,
} from '../support/fog-renderer-fake';
import { PerfProbeFake } from '../support/perf-probe-fake';

// A scene of 10 × 10 cells (640 px); Bia saw the first cell, then the first two.
const SAW_ONE_CELL = mapWithRuns(exploredMapOf(10, 10), [[0, 0, 4]]);
const SAW_TWO_CELLS = mapWithRuns(exploredMapOf(10, 10), [[0, 0, 8]]);
// What SAW_ONE_CELL explored, and what SAW_TWO_CELLS adds to it, in world px.
const FIRST_STRIP: FogRect = { x: 0, y: 0, width: 64, height: 16 };
const NEW_STRIP: FogRect = { x: 64, y: 0, width: 64, height: 16 };

function sheetAlpha({ container }: FogBake): number | undefined {
  const sheet = fogPartOf(container, 'fog-ground') as Container & {
    context: { instructions: { data: { style: { alpha: number } } }[] };
  };
  return sheet.context.instructions[0]?.data.style.alpha;
}

describe('PixiFogLayer bakes the fog once per key', () => {
  it('30 renders with the same key (an animated aura) bake the two sheets once', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    for (let frame = 0; frame < 30; frame += 1) fog.sync(fogOf('eye at 3,4'), renderer);

    expect(renderer.bakes).toHaveLength(2);
  });

  it('what shows on the board carries no mask and no filter: plain sprites of the baked sheets', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    expect(masksUnder(fog.container)).toBe(0);
    expect(filtersUnder(fog.container)).toBe(0);
    const { dimmed, explored, dark } = sheetsOf(fog);
    const shown = [dimmed, explored, dark].map(({ texture }) => texture);
    expect(renderer.bakes.map(({ target }) => target)).toEqual(expect.arrayContaining(shown));
  });

  it('a new key (the eye walks) bakes the two sheets again', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4'), renderer);

    fog.sync(fogOf('eye at 4,4'), renderer);

    expect(renderer.bakes).toHaveLength(4);
  });

  it('the openings are erased out of each sheet, through the fade', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4'), renderer);

    const erased = renderer.bakes.map(({ fade }) => fade.map(({ blendMode }) => blendMode));
    expect(erased).toEqual([['erase'], ['erase']]);
  });

  it('the penumbra sheet is at 55% and the dark one, over it, opaque', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4'), renderer);

    expect(renderer.bakes.map(sheetAlpha)).toEqual([0.55, 1]);
  });

  it('a scene of 6400 px bakes its fading sheets at 8 texels per cell (800 px a side)', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('big scene', 6400), renderer);

    const sides = renderer.bakes.map(({ target }) => target.source.pixelWidth);
    expect(sides).toEqual([800, 800]);
  });

  it('without fog nothing is baked and the layer hides', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(null, renderer);

    expect(renderer.bakes).toEqual([]);
    expect(fog.container.visible).toBe(false);
  });
});

describe('PixiFogLayer with the explored memory', () => {
  it('bakes the penumbra, the explored, the memory and the dark sheet over it, in that order', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    expect(renderer.bakes).toHaveLength(4);
    const { dimmed, explored, dark } = sheetsOf(fog);
    const [penumbra, seen, memory, opaque] = renderer.bakes;
    expect([penumbra, seen, opaque].map((bake) => bake?.target)).toEqual(
      [dimmed, explored, dark].map(({ texture }) => texture),
    );
    const base = fogPartOf(opaque?.container ?? fog.container, 'fog-base') as Sprite;
    expect(base.texture).toBe(memory?.target);
  });

  it('the explored sheet darkens to about 75% with the penumbra under it, and hands its texture to the wash', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const { explored } = sheetsOf(fog);
    // The penumbra sheet (55%) covers the explored part too.
    const light = (1 - 0.55) * (1 - explored.alpha);
    expect(light).toBeCloseTo(0.25, 2);
    expect(explored.visible).toBe(true);
    expect(fog.exploredMask()).toBe(explored.texture);
    expect(lastBakeInto(renderer, explored).target).toBe(fog.exploredMask());
  });

  it('no sprite of the layer blends in an advanced mode (the saturation one is gone)', () => {
    const fog = new PixiFogLayer();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), new FogRendererFake());

    const blends = fog.container.children.map(({ blendMode }) => blendMode);
    expect(blends).not.toContain('saturation');
    expect(fog.container.children).toHaveLength(3);
  });

  it('a new explored map with the same sight bakes the memory and the dark sheet alone', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    fog.sync(fogOf('eye at 3,4', 640, SAW_TWO_CELLS), renderer);

    expect(renderer.bakes).toHaveLength(6);
    expect(renderer.bakes[5]?.target).toBe(sheetsOf(fog).dark.texture);
  });

  it('the dark sheet opens the explored subcells too', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const ownOf = (bake: FogBake | undefined) =>
      fogPartOf(bake?.container as Container, 'fog-own') as Container & {
        context: { instructions: unknown[] };
      };
    const [, seen, , dark] = renderer.bakes;
    expect(ownOf(dark).context.instructions.length).toBeGreaterThan(
      ownOf(seen).context.instructions.length,
    );
  });

  it('the fade is a filter on the openings only while baking, of half a cell (32 world px)', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const strengths = renderer.bakes.map(({ fade }) => (fade[0] as { strength?: number }).strength);
    expect(strengths).toEqual([32, 32, 32, 32]);
    const leftOn = renderer.bakes.map(({ container }) => filtersUnder(container));
    expect(leftOn).toEqual([0, 0, 0, 0]);
  });

  it('a big scene fades over the same half cell in the world: the blur strength is in world px, not texels', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('big scene', 6400), renderer);

    const strengths = renderer.bakes.map(({ fade }) => (fade[0] as { strength?: number }).strength);
    expect(strengths).toEqual([32, 32]);
  });

  it('never turns the WebGL back buffer on: with a memory, without one or without fog', () => {
    const fog = new PixiFogLayer();
    const renderer = new BackBufferRendererFake();
    const switched: boolean[] = [];

    for (const shown of [fogOf('eye at 3,4', 640, SAW_ONE_CELL), fogOf('eye at 3,4'), null]) {
      fog.sync(shown, renderer);
      switched.push(renderer.backBuffer.useBackBuffer);
    }

    expect(switched).toEqual([false, false, false]);
  });

  it('without a memory the explored sprite hides, its sheet is not baked and there is no mask', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4'), renderer);

    expect(sheetsOf(fog).explored.visible).toBe(false);
    expect(fog.exploredMask()).toBeNull();
    expect(renderer.bakes).toHaveLength(2);
  });

  it('an empty memory (nothing explored yet) hides it as well', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, exploredMapOf(10, 10)), renderer);

    expect(sheetsOf(fog).explored.visible).toBe(false);
    expect(fog.exploredMask()).toBeNull();
  });

  it('the memory going away (the master, a scene that does not remember) takes the mask away', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    fog.sync(fogOf('eye at 3,4'), renderer);

    expect(fog.exploredMask()).toBeNull();
  });

  it('the fog going away takes the mask away, and before any sync there is none', () => {
    const fog = new PixiFogLayer();
    const before = fog.exploredMask();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), new FogRendererFake());

    fog.sync(null, new FogRendererFake());

    expect([before, fog.exploredMask()]).toEqual([null, null]);
  });
});

// The strokes of the openings of a bake (the growth of the known area), their widths.
function openingStrokeWidths({ container }: FogBake): number[] {
  const openings = fogPartOf(container, 'fog-openings');
  return openings.children.flatMap((child) => {
    const { instructions } = (
      child as unknown as {
        context: { instructions: { action: string; data: { style: { width?: number } } }[] };
      }
    ).context;
    return instructions
      .filter(({ action }) => action === 'stroke')
      .map(({ data }) => data.style.width ?? 0);
  });
}

describe('PixiFogLayer known area (the mask of the player wall lines)', () => {
  it('bakes on demand only: a sync alone bakes the fog sheets and not the known area', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4'), renderer);

    expect(renderer.bakes).toHaveLength(2);
  });

  it('asked twice under the same key, it bakes once, into the texture it gives', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4'), renderer);

    const first = fog.knownArea(1);
    fog.sync(fogOf('eye at 3,4'), renderer);
    const second = fog.knownArea(1);

    expect(renderer.bakes).toHaveLength(3);
    expect([first, second]).toEqual([renderer.bakes[2]?.target, renderer.bakes[2]?.target]);
  });

  it('a new key (the eye walks) bakes it again', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4'), renderer);
    fog.knownArea(1);

    fog.sync(fogOf('eye at 4,4'), renderer);
    fog.knownArea(1);

    expect(renderer.bakes).toHaveLength(6);
  });

  it.each([
    [0.25, 12],
    [1, 3],
    [1.1, 3 / 2 ** 0.25],
  ])(
    'has no fade, and at zoom %s its openings grow by half a wall line on screen (a stroke %s px wide): the back of a wall stays under the line',
    (zoom, width) => {
      const fog = new PixiFogLayer();
      const renderer = new FogRendererFake();
      fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

      fog.knownArea(zoom);

      const known = renderer.bakes.at(-1);
      if (!known) throw new Error('expected the known area baked');
      expect(known.fade).toEqual([]);
      const widths = new Set(openingStrokeWidths(known));
      expect(widths.size).toBe(1);
      expect([...widths][0]).toBeCloseTo(width, 6);
    },
  );

  it('close in (zoom 4) it still grows by half a texel of the scene texture (a stroke of 1 px)', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4'), renderer);

    fog.knownArea(4);

    const known = renderer.bakes.at(-1);
    if (!known) throw new Error('expected the known area baked');
    expect(new Set(openingStrokeWidths(known))).toEqual(new Set([1]));
  });

  it('a zoom inside the same quarter octave does not bake it again; the next step does', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4'), renderer);

    fog.knownArea(1.05);
    fog.knownArea(1.15);
    const sameStep = renderer.bakes.length;
    fog.knownArea(1.25);

    expect([sameStep, renderer.bakes.length]).toEqual([3, 4]);
  });

  it('without fog it is the empty texture, and nothing bakes', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(null, renderer);

    expect(fog.knownArea(1)).toBe(Texture.EMPTY);
    expect(renderer.bakes).toEqual([]);
  });
});

describe('PixiFogLayer tells the probe (?perf=1) what it bakes', () => {
  it('a new fog with a memory counts fog.bake once per sheet baked (3) and once for the memory', () => {
    const probe = new PerfProbeFake();
    const fog = new PixiFogLayer(probe);

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), new FogRendererFake());

    expect(probe.counts['fog.bake']).toBe(4);
  });

  it('the same fog again counts no bake more', () => {
    const probe = new PerfProbeFake();
    const fog = new PixiFogLayer(probe);
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    expect(probe.counts['fog.bake']).toBe(4);
  });

  it('the known area asked counts two bakes (its memory and itself); asked again on the same zoom step, none more', () => {
    const probe = new PerfProbeFake();
    const fog = new PixiFogLayer(probe);
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), new FogRendererFake());

    fog.knownArea(1.05);
    const once = probe.counts['fog.bake'];
    fog.knownArea(1.15);

    expect([once, probe.counts['fog.bake']]).toEqual([6, 6]);
  });

  it('gauges nothing (no back buffer switch to show) while it still counts its bakes', () => {
    const probe = new PerfProbeFake();
    const fog = new PixiFogLayer(probe);
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    fog.sync(fogOf('eye at 3,4'), renderer);

    expect(probe.gauges).toEqual({});
    expect(probe.counts['fog.bake']).toBe(renderer.bakes.length);
  });

  it('without a probe (NO_PERF_PROBE, the default) it still bakes the sheets, the memories and the known area', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    fog.knownArea(1);

    expect(renderer.bakes).toHaveLength(6);
  });
});

// The fade blurs half a cell; the blur reaches twice that (one cell, 64 px).
const REACH = 64;
// The box of what Bia sees now in every fog of these specs (`fogViewOf`).
const SEEN_BOX: FogRect = { x: 64, y: 64, width: 128, height: 128 };

describe('PixiFogLayer on a step of the player (the memory only grows)', () => {
  it('the eye walks a cell and the memory grows: no bake blurs the whole map', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    const before = renderer.bakes.length;

    fog.sync(fogOf('eye at 4,4', 640, SAW_ONE_CELL), renderer);
    fog.sync(fogOf('eye at 4,4', 640, SAW_TWO_CELLS), renderer);

    const faded = renderer.bakes.slice(before).filter(({ fade }) => fade.length > 0);
    expect(faded.length).toBeGreaterThan(0);
    expect(faded.filter(({ filterArea }) => filterArea === null)).toEqual([]);
  });

  it("each sync's dark sheet copies the memory and blurs only around what is seen now (clip a reach, blur two)", () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    const first = lastBakeInto(renderer, sheetsOf(fog).dark);
    fog.sync(fogOf('eye at 4,4', 640, SAW_TWO_CELLS), renderer);
    const second = lastBakeInto(renderer, sheetsOf(fog).dark);

    for (const dark of [first, second]) {
      expect(dark.clip).toEqual(grown(SEEN_BOX, REACH));
      expect(dark.filterArea).toEqual(grown(SEEN_BOX, 2 * REACH));
    }
  });

  it('the penumbra and explored sheets blur only the box of what is seen now, a reach around', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const { dimmed, explored } = sheetsOf(fog);
    const areas = [dimmed, explored].map((sheet) => lastBakeInto(renderer, sheet).filterArea);
    expect(areas).toEqual([grown(SEEN_BOX, REACH), grown(SEEN_BOX, REACH)]);
  });

  it('a map that grew under the same sight counts two bakes: the new strip over the memory (clear: false), then the dark sheet', () => {
    const probe = new PerfProbeFake();
    const fog = new PixiFogLayer(probe);
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    const before = probe.counts['fog.bake'] ?? 0;

    fog.sync(fogOf('eye at 3,4', 640, SAW_TWO_CELLS), renderer);

    expect((probe.counts['fog.bake'] ?? 0) - before).toBe(2);
    const [strip, dark] = renderer.bakes.slice(-2);
    expect([strip?.clear, strip?.rects]).toEqual([false, [FIRST_STRIP, NEW_STRIP]]);
    expect(dark?.target).toBe(sheetsOf(fog).dark.texture);
  });

  it('the known area draws the new strip alone over its memory, then itself', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    fog.knownArea(1);

    fog.sync(fogOf('eye at 3,4', 640, SAW_TWO_CELLS), renderer);
    const known = fog.knownArea(1);

    const [memory, sheet] = renderer.bakes.slice(-2);
    expect([memory?.clear, memory?.rects]).toEqual([false, [grown(NEW_STRIP, 1.5)]]);
    expect(sheet?.target).toBe(known);
  });
});
