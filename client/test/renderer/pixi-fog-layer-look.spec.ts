import { exploredMapOf, mapWithRuns } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { PixiFogLayer } from '@/renderer/pixi-fog-layer';
import {
  BackBufferRendererFake,
  FogRendererFake,
  fogSheetsOf,
  fogViewOf,
} from '../support/fog-renderer-fake';

// A scene of 10 × 10 cells (640 px) where Bia explored the first cell.
const SAW_ONE_CELL = mapWithRuns(exploredMapOf(10, 10), [[0, 0, 4]]);
const FOG = fogViewOf('eye at 3,4', 640, SAW_ONE_CELL);
const LIGHT = { fade: false, wash: false } as const;
const FULL = { fade: true, wash: true } as const;

function shownFog(): Readonly<{ fog: PixiFogLayer; renderer: FogRendererFake }> {
  const fog = new PixiFogLayer();
  const renderer = new FogRendererFake();
  fog.sync(FOG, renderer);
  return { fog, renderer };
}

describe('PixiFogLayer with the light look ("Névoa leve": no fade, no wash)', () => {
  it('the next sync bakes every sheet again without any filter', () => {
    const { fog, renderer } = shownFog();
    const before = renderer.bakes.length;

    fog.setLook(LIGHT);
    fog.sync(FOG, renderer);

    const light = renderer.bakes.slice(before);
    expect(light).toHaveLength(4);
    expect(light.filter(({ fade }) => fade.length > 0)).toEqual([]);
    expect(renderer.bakes.slice(0, before).every(({ fade }) => fade.length > 0)).toBe(true);
  });

  it('hands no mask to the wash and keeps the explored dark at ~75%', () => {
    const { fog, renderer } = shownFog();

    fog.setLook(LIGHT);
    fog.sync(FOG, renderer);

    const { explored } = fogSheetsOf(fog);
    expect(explored.visible).toBe(true);
    expect(fog.exploredMask()).toBeNull();
    // The penumbra sheet (55%) covers the explored part too: the same darkness as the full look.
    expect((1 - 0.55) * (1 - explored.alpha)).toBeCloseTo(0.25, 2);
  });

  it('the same look again bakes nothing', () => {
    const { fog, renderer } = shownFog();
    fog.setLook(LIGHT);
    fog.sync(FOG, renderer);
    const before = renderer.bakes.length;

    fog.setLook({ ...LIGHT });
    fog.sync(FOG, renderer);

    expect(renderer.bakes).toHaveLength(before);
  });

  it('back to the full look, it bakes again through the blur and hands the mask again', () => {
    const { fog, renderer } = shownFog();
    fog.setLook(LIGHT);
    fog.sync(FOG, renderer);
    const before = renderer.bakes.length;

    fog.setLook(FULL);
    fog.sync(FOG, renderer);

    const full = renderer.bakes.slice(before);
    expect(full).toHaveLength(4);
    expect(full.every(({ fade }) => fade.length > 0)).toBe(true);
    expect(fog.exploredMask()).toBe(fogSheetsOf(fog).explored.texture);
  });

  it('the fade alone off keeps the mask of the wash', () => {
    const { fog, renderer } = shownFog();

    fog.setLook({ fade: false, wash: true });
    fog.sync(FOG, renderer);

    expect(fog.exploredMask()).toBe(fogSheetsOf(fog).explored.texture);
  });

  it('no look turns the WebGL back buffer on', () => {
    const fog = new PixiFogLayer();
    const renderer = new BackBufferRendererFake();
    const switched: boolean[] = [];

    for (const look of [FULL, LIGHT, { fade: false, wash: true }, FULL]) {
      fog.setLook(look);
      fog.sync(FOG, renderer);
      switched.push(renderer.backBuffer.useBackBuffer);
    }

    expect(switched).toEqual([false, false, false, false]);
  });

  it('a look set before any fog is shown is the one the first sync bakes with', () => {
    const fog = new PixiFogLayer();
    const renderer = new FogRendererFake();

    fog.setLook(LIGHT);
    fog.sync(FOG, renderer);

    expect(renderer.bakes.filter(({ fade }) => fade.length > 0)).toEqual([]);
    expect(fog.exploredMask()).toBeNull();
  });
});
