import { describe, expect, it } from 'vitest';
import type { Point } from '@/renderer/camera';
import { boxOfOpenings, FogSheet, grownBy, patchAround } from '@/renderer/fog-sheet';
import type { FogRect } from '@/renderer/fog-view';
import { NO_PERF_PROBE } from '@/lib/perf-probe';
import { FogRendererFake, fogViewOf } from '../support/fog-renderer-fake';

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
