import { describe, expect, it } from 'vitest';
import { FogMemorySheet, type MemoryStep } from '@/renderer/fog-memory-sheet';
import type { FogRect } from '@/renderer/fog-view';
import { FogRendererFake, grown } from '../support/fog-renderer-fake';
import { PerfProbeFake } from '../support/perf-probe-fake';

const SCENE = { width: 640, height: 640 };
// One subcell row of a cell each (world px): one strip by the corner, one far, one new beside it.
const NEAR: FogRect = { x: 0, y: 0, width: 64, height: 16 };
const FAR: FogRect = { x: 512, y: 512, width: 64, height: 16 };
const NEW: FogRect = { x: 64, y: 0, width: 64, height: 16 };
// The fade blurs half a cell; the blur reaches twice that (one cell, 64 px).
const REACH = 64;

const FIRST: MemoryStep = { rects: [NEAR, FAR], pieces: [], added: null };
const GREW: MemoryStep = {
  rects: [NEAR, FAR, NEW],
  pieces: [],
  added: { rects: [NEW], pieces: [] },
};
const NOTHING: MemoryStep = { rects: [], pieces: [], added: null };

function stepsOn(sheet: FogMemorySheet, steps: readonly MemoryStep[], grow = 0): FogRendererFake {
  const renderer = new FogRendererFake();
  for (const step of steps) sheet.sync(renderer, SCENE, step, grow);
  return renderer;
}

describe('FogMemorySheet with the fade (the explored memory of the dark sheet)', () => {
  it('the first map bakes every strip into a cleared texture, through the fade', () => {
    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST]);

    expect(renderer.bakes).toHaveLength(1);
    const [bake] = renderer.bakes;
    expect(bake?.clear).toBe(true);
    expect(bake?.rects).toEqual([NEAR, FAR]);
    expect(bake?.fade.map(({ blendMode }) => blendMode)).toEqual(['erase']);
    expect(bake?.clip).toBeNull();
  });

  it('a map that only grew draws over the texture (clear: false) the new strip and the old ones in reach, clipped a reach around it', () => {
    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST, GREW]);

    expect(renderer.bakes).toHaveLength(2);
    const grew = renderer.bakes[1];
    expect(grew?.clear).toBe(false);
    expect(grew?.rects).toEqual([NEAR, NEW]);
    expect(grew?.clip).toEqual(grown(NEW, REACH));
    expect(grew?.filterArea).toEqual(grown(NEW, 2 * REACH));
    expect(grew?.target).toBe(renderer.bakes[0]?.target);
  });

  it('the same step again bakes nothing', () => {
    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST, FIRST]);

    expect(renderer.bakes).toHaveLength(1);
  });

  it('a new map with nothing new (an empty step added) bakes nothing', () => {
    const same: MemoryStep = { ...FIRST, added: { rects: [], pieces: [] } };

    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST, same]);

    expect(renderer.bakes).toHaveLength(1);
  });

  it('a map that lost subcells (the master erased) bakes everything again into a cleared texture', () => {
    const erased: MemoryStep = { rects: [FAR], pieces: [], added: null };

    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST, erased]);

    expect(renderer.bakes.map(({ clear, rects }) => ({ clear, rects }))).toEqual([
      { clear: true, rects: [NEAR, FAR] },
      { clear: true, rects: [FAR] },
    ]);
  });

  it('a scene of another size gets a new texture, baked whole even when the map only grew', () => {
    const sheet = new FogMemorySheet({ fade: true });
    const renderer = new FogRendererFake();
    sheet.sync(renderer, SCENE, FIRST);

    sheet.sync(renderer, { width: 1280, height: 640 }, GREW);

    const [first, resized] = renderer.bakes;
    expect(resized?.target).not.toBe(first?.target);
    expect(resized?.target.width).toBe(1280);
    expect([resized?.clear, resized?.rects]).toEqual([true, [NEAR, FAR, NEW]]);
  });

  it('nothing explored has no texture and bakes nothing; the first strips after it bake whole', () => {
    const sheet = new FogMemorySheet({ fade: true });
    const renderer = new FogRendererFake();

    const empty = sheet.sync(renderer, SCENE, NOTHING);
    const bakesWhenEmpty = renderer.bakes.length;
    const first = sheet.sync(renderer, SCENE, {
      ...FIRST,
      added: { rects: FIRST.rects, pieces: [] },
    });

    expect([empty, bakesWhenEmpty]).toEqual([null, 0]);
    expect(first).toBe(renderer.bakes[0]?.target);
    expect([renderer.bakes[0]?.clear, renderer.bakes[0]?.rects]).toEqual([true, [NEAR, FAR]]);
  });

  it('a memory erased to nothing and then grown again bakes whole, never over the old strips', () => {
    const again: MemoryStep = { rects: [NEW], pieces: [], added: { rects: [NEW], pieces: [] } };

    const renderer = stepsOn(new FogMemorySheet({ fade: true }), [FIRST, NOTHING, again]);

    expect(renderer.bakes.map(({ clear, rects }) => ({ clear, rects }))).toEqual([
      { clear: true, rects: [NEAR, FAR] },
      { clear: true, rects: [NEW] },
    ]);
  });

  it('counts fog.bake on the probe once per bake', () => {
    const probe = new PerfProbeFake();

    stepsOn(new FogMemorySheet({ fade: true }, probe), [FIRST, FIRST, GREW]);

    expect(probe.counts['fog.bake']).toBe(2);
  });
});

describe('FogMemorySheet without the fade (the known area of the wall lines)', () => {
  it('draws the strips white and grown, with no filter at all', () => {
    const renderer = stepsOn(new FogMemorySheet({ fade: false }), [FIRST], 3);

    const [bake] = renderer.bakes;
    expect([bake?.fade, bake?.filterArea, bake?.clip]).toEqual([[], null, null]);
    expect(bake?.rects).toEqual([grown(NEAR, 3), grown(FAR, 3)]);
  });

  it('a map that only grew draws its new strip alone over the texture (clear: false)', () => {
    const renderer = stepsOn(new FogMemorySheet({ fade: false }), [FIRST, GREW], 3);

    const grew = renderer.bakes[1];
    expect([grew?.clear, grew?.rects]).toEqual([false, [grown(NEW, 3)]]);
  });

  it('a new zoom step (another growth) bakes everything again into a cleared texture', () => {
    const sheet = new FogMemorySheet({ fade: false });
    const renderer = new FogRendererFake();
    sheet.sync(renderer, SCENE, FIRST, 3);

    sheet.sync(renderer, SCENE, GREW, 1.5);

    const zoomed = renderer.bakes[1];
    expect([zoomed?.clear, zoomed?.rects]).toEqual([
      true,
      [grown(NEAR, 1.5), grown(FAR, 1.5), grown(NEW, 1.5)],
    ]);
  });
});

describe('FogMemorySheet with the fade turned off ("Névoa leve")', () => {
  it('turning the fade off bakes the same memory whole again, erased with no filter', () => {
    const sheet = new FogMemorySheet({ fade: true });
    const renderer = stepsOn(sheet, [FIRST]);

    sheet.setFade(false);
    sheet.sync(renderer, SCENE, FIRST);

    const light = renderer.bakes[1];
    expect(renderer.bakes).toHaveLength(2);
    expect([light?.clear, light?.fade, light?.filterArea]).toEqual([true, [], null]);
    expect([light?.openingsBlend, light?.groundLaid, light?.rects]).toEqual([
      'erase',
      true,
      [NEAR, FAR],
    ]);
  });

  it('a map that only grew erases its new strip alone over the memory, with no fog laid again', () => {
    const sheet = new FogMemorySheet({ fade: true });
    sheet.setFade(false);

    const renderer = stepsOn(sheet, [FIRST, GREW]);

    const grew = renderer.bakes[1];
    expect([grew?.clear, grew?.rects, grew?.clip]).toEqual([false, [NEW], null]);
    expect([grew?.groundLaid, grew?.openingsBlend, grew?.fade]).toEqual([false, 'erase', []]);
  });

  it('the same fade again bakes nothing; off and on again bakes whole through the blur', () => {
    const sheet = new FogMemorySheet({ fade: true });
    const renderer = stepsOn(sheet, [FIRST]);

    sheet.setFade(true);
    sheet.sync(renderer, SCENE, FIRST);
    sheet.setFade(false);
    sheet.setFade(true);
    sheet.sync(renderer, SCENE, FIRST);

    expect(renderer.bakes).toHaveLength(2);
    const again = renderer.bakes[1];
    expect([again?.clear, again?.fade.length, again?.openingsBlend]).toEqual([true, 1, 'normal']);
  });

  it('the known area never fades: turning the fade on leaves it white, unblurred', () => {
    const sheet = new FogMemorySheet({ fade: false });
    sheet.setFade(true);

    const renderer = stepsOn(sheet, [FIRST], 3);

    const [bake] = renderer.bakes;
    expect([bake?.fade, bake?.openingsBlend]).toEqual([[], 'normal']);
  });
});

describe('FogMemorySheet texture on a scene of 100 cells (6400 px)', () => {
  const BIG = { width: 6400, height: 6400 };

  function bigStepsOn(sheet: FogMemorySheet, steps: readonly MemoryStep[]): FogRendererFake {
    const renderer = new FogRendererFake();
    for (const step of steps) sheet.sync(renderer, BIG, step);
    return renderer;
  }

  it('with the fade it bakes at 12 texels per cell (0.1875), the same as the dark sheet it feeds', () => {
    const renderer = bigStepsOn(new FogMemorySheet({ fade: true }), [FIRST]);

    expect(renderer.bakes.map(({ resolution }) => resolution)).toEqual([0.1875]);
  });

  it('without the fade (the known area) it bakes whole, at the 2048 px cap (0.32)', () => {
    const renderer = bigStepsOn(new FogMemorySheet({ fade: false }), [FIRST]);

    expect(renderer.bakes.map(({ resolution }) => resolution)).toEqual([0.32]);
  });

  it('a map that only grew still draws only the new part over the reduced texture', () => {
    const renderer = bigStepsOn(new FogMemorySheet({ fade: true }), [FIRST, GREW]);

    const [first, grew] = renderer.bakes;
    expect([grew?.clear, grew?.resolution, grew?.clip]).toEqual([false, 0.1875, grown(NEW, REACH)]);
    expect(grew?.target).toBe(first?.target);
  });

  it('turning the fade off bakes the memory whole again at the whole resolution', () => {
    const sheet = new FogMemorySheet({ fade: true });
    const renderer = bigStepsOn(sheet, [FIRST]);

    sheet.setFade(false);
    sheet.sync(renderer, BIG, FIRST);

    const looks = renderer.bakes.map(({ clear, resolution }) => [clear, resolution]);
    expect(looks).toEqual([
      [true, 0.1875],
      [true, 0.32],
    ]);
  });
});
