import { describe, expect, it } from 'vitest';
import type { Point } from '@/renderer/camera';
import { boxOfOpenings, FogSheet, grownBy, patchAround } from '@/renderer/fog-sheet';
import type { FogRect } from '@/renderer/fog-view';
import { FogMemorySheet } from '@/renderer/fog-memory-sheet';
import { PixiFogLayer } from '@/renderer/pixi-fog-layer';
import { NO_PERF_PROBE } from '@/lib/perf-probe';
import { blurredTexelsOf, FogRendererFake, fogViewOf } from '../support/fog-renderer-fake';
import { stressFogStepOf } from '../support/stress-fog';

function squareAt(x: number, y: number, side: number): Point[] {
  return [
    { x, y },
    { x: x + side, y },
    { x: x + side, y: y + side },
    { x, y: y + side },
  ];
}

const NOTHING = { own: [], lit: [] } as const;

describe('boxOfOpenings', () => {
  it('spans the own areas, the holes, the rects and the pieces', () => {
    const box = boxOfOpenings({
      own: [[squareAt(64, 64, 64)]],
      lit: [],
      holes: [{ x: 0, y: 200, width: 16, height: 16 }],
      rects: [{ x: 300, y: 0, width: 16, height: 16 }],
      pieces: [squareAt(100, 400, 8)],
    });

    expect(box).toEqual({ x: 0, y: 0, width: 316, height: 408 });
  });

  it('grows by the openings own growth', () => {
    const box = boxOfOpenings({ own: [[squareAt(64, 64, 64)]], lit: [], grow: 3 });

    expect(box).toEqual({ x: 61, y: 61, width: 70, height: 70 });
  });

  it('a light counts only where the sight lines reach it (box over box)', () => {
    const lit = [squareAt(0, 0, 200)];

    const box = boxOfOpenings({ ...NOTHING, lit, sightLines: [squareAt(150, 150, 100)] });

    expect(box).toEqual({ x: 150, y: 150, width: 50, height: 50 });
  });

  it('a light no sight line reaches opens nothing', () => {
    const lit = [squareAt(400, 400, 100)];

    expect(boxOfOpenings({ ...NOTHING, lit, sightLines: [squareAt(0, 0, 100)] })).toBeNull();
    expect(boxOfOpenings({ ...NOTHING, lit })).toBeNull();
  });

  it('nothing to open has no box', () => {
    expect(boxOfOpenings({ own: [[]], lit: [], holes: [], rects: [] })).toBeNull();
  });
});

describe('grownBy', () => {
  it('grows a rectangle by the same amount on every side', () => {
    const grown = grownBy({ x: 64, y: 0, width: 64, height: 16 }, 64);

    expect(grown).toEqual({ x: 0, y: -64, width: 192, height: 144 });
  });
});

describe('patchAround (the zone a change touches, and what its blur reads)', () => {
  // A new strip; the zone is a reach (64 px) around it, the blur reads a reach farther.
  const CHANGED: FogRect = { x: 64, y: 0, width: 64, height: 16 };
  const IN_ZONE: FogRect = { x: 0, y: 0, width: 64, height: 16 };
  const PAST_THE_ZONE: FogRect = { x: 224, y: 0, width: 16, height: 16 };
  const OUT_OF_REACH: FogRect = { x: 272, y: 0, width: 16, height: 16 };

  it('the zone is a reach around the change', () => {
    const { zone } = patchAround({ rects: [], pieces: [] }, CHANGED);

    expect(zone).toEqual({ x: 0, y: -64, width: 192, height: 144 });
  });

  it('reads the strips a reach past the zone too (their fade enters it), never farther', () => {
    const area = { rects: [IN_ZONE, PAST_THE_ZONE, OUT_OF_REACH], pieces: [] };

    const { near } = patchAround(area, CHANGED);

    expect(near.rects).toEqual([IN_ZONE, PAST_THE_ZONE]);
  });

  it('a piece cut at a wall is read by its box', () => {
    const near = squareAt(240, 100, 8);
    const far = squareAt(300, 100, 8);

    const read = patchAround({ rects: [], pieces: [near, far] }, CHANGED).near.pieces;

    expect(read).toEqual([near]);
  });
});

describe('FogSheet with the fade turned off ("Névoa leve")', () => {
  const FOG = fogViewOf('eye at 3,4');
  const SEEN = { own: [FOG.dim], lit: [] } as const;

  it('the same key bakes again once the fade is turned off, erasing with no filter', () => {
    const sheet = new FogSheet({ alpha: 1 }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();
    sheet.bake(renderer, FOG, FOG.key, SEEN);

    sheet.setFade(false);
    sheet.bake(renderer, FOG, FOG.key, SEEN);

    const light = renderer.bakes[1];
    expect(renderer.bakes).toHaveLength(2);
    expect([light?.fade, light?.filterArea, light?.openingsBlend]).toEqual([[], null, 'erase']);
  });

  it('the same fade again bakes nothing; turned back on, it bakes through the blur', () => {
    const sheet = new FogSheet({ alpha: 1 }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();
    sheet.bake(renderer, FOG, FOG.key, SEEN);

    sheet.setFade(true);
    sheet.bake(renderer, FOG, FOG.key, SEEN);
    sheet.setFade(false);
    sheet.setFade(true);
    sheet.bake(renderer, FOG, FOG.key, SEEN);

    const again = renderer.bakes[1];
    expect(renderer.bakes).toHaveLength(2);
    expect([again?.fade.length, again?.openingsBlend]).toEqual([1, 'normal']);
  });

  it('a clear sheet (the known area) never fades and draws its openings white, not erased', () => {
    const sheet = new FogSheet({ alpha: 0, fade: false }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();

    sheet.setFade(true);
    sheet.bake(renderer, FOG, FOG.key, SEEN);

    const [bake] = renderer.bakes;
    expect([bake?.fade, bake?.openingsBlend]).toEqual([[], 'normal']);
  });
});

describe('FogSheet texture (8 texels per cell where it fades, whole where it does not)', () => {
  // A scene of 100 cells: 2048 px a side whole (0.32), 800 at 8 texels per cell (0.125).
  const BIG = fogViewOf('eye at 3,4', 6400);
  const SEEN = { own: [BIG.dim], lit: [] } as const;

  it('a sheet that fades bakes at 8 texels per cell through a blur of 3 passes and half a cell', () => {
    const renderer = new FogRendererFake();

    new FogSheet({ alpha: 1 }, NO_PERF_PROBE).bake(renderer, BIG, BIG.key, SEEN);

    const [bake] = renderer.bakes;
    expect([bake?.resolution, bake?.blurQuality]).toEqual([0.125, 3]);
    expect((bake?.fade[0] as { strength?: number } | undefined)?.strength).toBe(32);
  });

  it('with the fade turned off it bakes whole and unblurred; turned on again, reduced, once', () => {
    const sheet = new FogSheet({ alpha: 1 }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();
    sheet.bake(renderer, BIG, BIG.key, SEEN);

    sheet.setFade(false);
    sheet.bake(renderer, BIG, BIG.key, SEEN);
    sheet.setFade(true);
    sheet.bake(renderer, BIG, BIG.key, SEEN);
    sheet.bake(renderer, BIG, BIG.key, SEEN);

    const looks = renderer.bakes.map(({ resolution, blurQuality }) => [resolution, blurQuality]);
    expect(looks).toEqual([
      [0.125, 3],
      [0.32, null],
      [0.125, 3],
    ]);
  });

  it('a sheet built without the fade (the known area) always bakes whole', () => {
    const sheet = new FogSheet({ alpha: 0, fade: false }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();

    sheet.setFade(true);
    sheet.bake(renderer, BIG, BIG.key, SEEN);

    expect(renderer.bakes.map(({ resolution }) => resolution)).toEqual([0.32]);
  });

  it('the memory it copies under what is seen bakes at the same resolution as the sheet', () => {
    const memory = new FogMemorySheet({ fade: true });
    const sheet = new FogSheet({ alpha: 1 }, NO_PERF_PROBE);
    const renderer = new FogRendererFake();
    const rects = [{ x: 0, y: 0, width: 64, height: 16 }];
    const texture = memory.sync(renderer, BIG, { rects, pieces: [], added: null });
    if (!texture) throw new Error('expected the memory baked');

    sheet.bake(renderer, BIG, BIG.key, SEEN, { texture, area: { rects, pieces: [] } });

    expect(renderer.bakes.map(({ resolution }) => resolution)).toEqual([0.125, 0.125]);
  });
});

describe('the blur a step of the eye costs on the stress scene', () => {
  // Regression: before the sheets baked at 8 texels per cell, this same step blurred ~20.2
  // million texels with 10% explored and ~12.6 million with 80% (the sheets at the 2048 px cap on
  // the 6400 px scene), measured by this fake before the change.
  const BLURRED_BEFORE = { '0.1': 20_227_031, '0.8': 12_561_940 } as const;

  it.each(['0.1', '0.8'] as const)(
    'with %s of the dungeon explored it blurs at most a sixth of what it did',
    (fraction) => {
      const { fogs, grownFogs } = stressFogStepOf(Number(fraction));
      const [before, sight, grownFog] = [fogs[0], fogs[1], grownFogs[1]];
      if (!before || !sight || !grownFog) throw new Error('expected the two steps of the eye');
      const layer = new PixiFogLayer();
      layer.sync(before, new FogRendererFake());
      layer.knownArea(1);
      const renderer = new FogRendererFake();

      layer.sync(sight, renderer);
      layer.knownArea(1);
      layer.sync(grownFog, renderer);
      layer.knownArea(1);

      const blurred = renderer.bakes.reduce((sum, bake) => sum + blurredTexelsOf(bake), 0);
      expect(blurred).toBeGreaterThan(0);
      expect(blurred).toBeLessThanOrEqual(BLURRED_BEFORE[fraction] / 6);
    },
  );
});

describe('FogSheet blur strength', () => {
  // Regression: the strength was set to half a cell times the texture's resolution, as if Pixi 8
  // read it in texels; it reads it in logical units (`uInputSize = input.source.width` in the
  // FilterSystem), so the fade shrank to 4 world px at 0.125 (and to ~10 px at 0.32 before).
  it.each([
    [640, 0.125],
    [6400, 0.125],
    [32768, 0.0625],
  ])(
    'the blur strength is half a cell in the world at any texture resolution (scene %i px, resolution %s)',
    (size, resolution) => {
      const fog = fogViewOf('eye at 3,4', size);
      const renderer = new FogRendererFake();

      new FogSheet({ alpha: 1 }, NO_PERF_PROBE).bake(renderer, fog, fog.key, {
        own: [fog.dim],
        lit: [],
      });

      const [bake] = renderer.bakes;
      expect(bake?.resolution).toBe(resolution);
      expect((bake?.fade[0] as { strength?: number } | undefined)?.strength).toBe(32);
    },
  );
});
