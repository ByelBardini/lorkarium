import { describe, expect, it } from 'vitest';
import { SceneRenderTexture, sceneTextureResolution } from '@/renderer/scene-render-texture';

describe('sceneTextureResolution', () => {
  it('a scene of 100 cells (6400 px) is drawn at the 2048 px cap without a density', () => {
    expect(sceneTextureResolution(6400, 6400)).toBe(0.32);
  });

  it('with 12 texels per cell a scene of 100 cells is drawn at 12 / 64', () => {
    expect(sceneTextureResolution(6400, 6400, 12)).toBe(0.1875);
  });

  it('a small scene (1280 px) is drawn whole without a density, at 12 / 64 with one', () => {
    expect(sceneTextureResolution(1280, 1280)).toBe(1);
    expect(sceneTextureResolution(1280, 1280, 12)).toBe(0.1875);
  });

  it('a density past the cap on a giant scene gives way to the cap (the least of the three)', () => {
    expect(sceneTextureResolution(32768, 32768, 32)).toBe(0.0625);
  });

  it('a density above 64 texels per cell never draws past the whole resolution', () => {
    expect(sceneTextureResolution(640, 640, 128)).toBe(1);
  });
});

describe('SceneRenderTexture', () => {
  it('the same scene and the same density give back the same texture', () => {
    const scene = new SceneRenderTexture();

    const first = scene.of(6400, 6400, 12);

    expect(scene.of(6400, 6400, 12)).toBe(first);
    expect(first.source.resolution).toBe(0.1875);
  });

  it('another density makes a new texture at its resolution and destroys the old one', () => {
    const scene = new SceneRenderTexture();
    const reduced = scene.of(6400, 6400, 12);

    const whole = scene.of(6400, 6400);

    expect(whole).not.toBe(reduced);
    expect(whole.source.resolution).toBe(0.32);
    expect(reduced.destroyed).toBe(true);
  });

  it('another size makes a new texture and destroys the old one', () => {
    const scene = new SceneRenderTexture();
    const small = scene.of(640, 640);

    const big = scene.of(1280, 640);

    expect(big).not.toBe(small);
    expect(big.width).toBe(1280);
    expect(small.destroyed).toBe(true);
  });
});
