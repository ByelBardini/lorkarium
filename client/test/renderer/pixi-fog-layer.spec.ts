import { exploredMapOf, mapWithRuns, type ExploredMap } from '@lorkarium/game-core';
import { Texture, type Container, type Filter, type RenderTexture, type Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { FogView } from '@/renderer/fog-view';
import { PixiFogLayer, type FogRenderer } from '@/renderer/pixi-fog-layer';

type Bake = Readonly<{
  container: Container;
  target: RenderTexture;
  /** The filters on the openings while this bake ran. */
  fade: readonly Filter[];
}>;

/** The GPU without WebGL: keeps every bake (`render` into a texture) the fog asks for, and the
 *  back buffer switch the blend modes need. */
class FogRendererFake implements FogRenderer {
  readonly bakes: Bake[] = [];
  readonly backBuffer = { useBackBuffer: false };

  render({ container, target }: Parameters<FogRenderer['render']>[0]): void {
    const fade = container.children[1]?.filters;
    this.bakes.push({ container, target, fade: Array.isArray(fade) ? [...fade] : [] });
  }
}

const SQUARE = [
  { x: 64, y: 64 },
  { x: 192, y: 64 },
  { x: 192, y: 192 },
];
// A scene of 10 × 10 cells (640 px); Bia saw the first cell, then the first two.
const SAW_ONE_CELL = mapWithRuns(exploredMapOf(10, 10), [[0, 0, 4]]);
const SAW_TWO_CELLS = mapWithRuns(exploredMapOf(10, 10), [[0, 0, 8]]);

function fogOf(sightKey: string, size = 640, explored: ExploredMap | null = null): FogView {
  return {
    width: size,
    height: size,
    dim: [SQUARE],
    bright: [SQUARE],
    holes: [],
    lit: { bright: [], dim: [] },
    sightLines: [],
    blockerHoles: { bright: [], dim: [] },
    walls: [],
    explored,
    sightKey,
    key: `${sightKey}|${explored ? explored.bits.join() : ''}`,
  };
}

function masksUnder(node: Container): number {
  const own = node.mask || (node.effects?.length ?? 0) > 0 ? 1 : 0;
  return node.children.reduce((count, child) => count + masksUnder(child), own);
}

function filtersUnder(node: Container): number {
  const own = Array.isArray(node.filters) ? node.filters.length : node.filters ? 1 : 0;
  return node.children.reduce((count, child) => count + filtersUnder(child), own);
}

function sheetsOf(fog: PixiFogLayer): Record<'dimmed' | 'washed' | 'explored' | 'dark', Sprite> {
  const [dimmed, washed, explored, dark] = fog.container.children as Sprite[];
  if (!dimmed || !washed || !explored || !dark) throw new Error('expected four fog sprites');
  return { dimmed, washed, explored, dark };
}

function sheetAlpha({ container }: Bake): number | undefined {
  const sheet = container.children[0] as Container & {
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
    expect(shown).toEqual(renderer.bakes.map(({ target }) => target));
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

  it('a scene of 6400 px bakes into a texture of at most 2048 px a side', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('big scene', 6400), renderer);

    const sides = renderer.bakes.map(({ target }) => target.source.pixelWidth);
    expect(sides).toEqual([2048, 2048]);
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
  it('bakes three sheets: penumbra, explored and dark, in that order', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    expect(renderer.bakes).toHaveLength(3);
    const { dimmed, explored, dark } = sheetsOf(fog);
    expect(renderer.bakes.map(({ target }) => target)).toEqual(
      [dimmed, explored, dark].map(({ texture }) => texture),
    );
  });

  it('the explored sheet darkens to about 75% with the penumbra under it, and washes the color out', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const { washed, explored } = sheetsOf(fog);
    // The penumbra sheet (55%) covers the explored part too.
    const light = (1 - 0.55) * (1 - explored.alpha);
    expect(light).toBeCloseTo(0.25, 2);
    expect(washed.blendMode).toBe('saturation');
    expect(washed.texture).toBe(explored.texture);
    expect([washed.visible, explored.visible]).toEqual([true, true]);
  });

  it('a new explored map with the same sight bakes the dark sheet alone', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    fog.sync(fogOf('eye at 3,4', 640, SAW_TWO_CELLS), renderer);

    expect(renderer.bakes).toHaveLength(4);
    expect(renderer.bakes[3]?.target).toBe(sheetsOf(fog).dark.texture);
  });

  it('the dark sheet opens the explored subcells too', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const openings = (bake: Bake | undefined) => bake?.container.children[1] as Container;
    const ownOf = (bake: Bake | undefined) =>
      openings(bake).children[0] as Container & {
        context: { instructions: unknown[] };
      };
    const [, seen, dark] = renderer.bakes;
    expect(ownOf(dark).context.instructions.length).toBeGreaterThan(
      ownOf(seen).context.instructions.length,
    );
  });

  it('the fade is a filter on the openings only while baking, of half a cell', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    const strengths = renderer.bakes.map(({ fade }) => (fade[0] as { strength?: number }).strength);
    expect(strengths).toEqual([32, 32, 32]);
    const leftOn = renderer.bakes.map(({ container }) => filtersUnder(container));
    expect(leftOn).toEqual([0, 0, 0]);
  });

  it('on a scene drawn smaller the fade shrinks with the texture', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('big scene', 6400), renderer);

    const strengths = renderer.bakes.map(({ fade }) => (fade[0] as { strength?: number }).strength);
    expect(strengths).toEqual([10.24, 10.24]);
  });

  it('the back buffer the color wash needs is on only while explored is shown', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);
    const withMemory = renderer.backBuffer.useBackBuffer;
    fog.sync(fogOf('eye at 3,4'), renderer);
    const withoutMemory = renderer.backBuffer.useBackBuffer;

    expect([withMemory, withoutMemory]).toEqual([true, false]);
  });

  it('without a memory the explored sprites hide and their sheet is not baked', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4'), renderer);

    const { washed, explored } = sheetsOf(fog);
    expect([washed.visible, explored.visible]).toEqual([false, false]);
    expect(renderer.bakes).toHaveLength(2);
  });

  it('an empty memory (nothing explored yet) hides them as well', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.sync(fogOf('eye at 3,4', 640, exploredMapOf(10, 10)), renderer);

    expect(sheetsOf(fog).explored.visible).toBe(false);
    expect(renderer.backBuffer.useBackBuffer).toBe(false);
  });

  it('the fog going away turns the back buffer off', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();
    fog.sync(fogOf('eye at 3,4', 640, SAW_ONE_CELL), renderer);

    fog.sync(null, renderer);

    expect(renderer.backBuffer.useBackBuffer).toBe(false);
  });
});

// The strokes of the openings of a bake (the growth of the known area), their widths.
function openingStrokeWidths({ container }: Bake): number[] {
  const openings = container.children[1] as Container;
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
