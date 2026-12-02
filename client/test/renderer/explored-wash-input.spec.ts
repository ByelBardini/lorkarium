import { Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { exploredWashInputOf } from '@/renderer/explored-wash-input';
import { SCENE_COLOR } from '@/renderer/pixi-scene-grid';

const MAP_URL = '/api/assets/map.webp';
const SCENE = { width: 1280, height: 640 };
const MASK = Texture.WHITE;

// The board's texture cache: only the urls already loaded answer a texture.
class LoadedTexturesFake {
  constructor(private readonly loaded: ReadonlyMap<string, Texture>) {}

  textureOf(url: string): Texture | null {
    return this.loaded.get(url) ?? null;
  }
}

const MAP_TEXTURE = new Texture();
const MAP_LOADED = new LoadedTexturesFake(new Map([[MAP_URL, MAP_TEXTURE]]));
const NOTHING_LOADED = new LoadedTexturesFake(new Map());
// A background stretched past the image's own proportion (the master broke it).
const BACKGROUND = { url: MAP_URL, width: 1200, height: 600 };

describe('exploredWashInputOf', () => {
  it('a loaded background hands its texture at the size it is stretched to on the board', () => {
    const view = { background: BACKGROUND, sceneSize: SCENE };

    const input = exploredWashInputOf(view, MAP_LOADED, MASK);

    expect(input).toEqual({
      background: { texture: MAP_TEXTURE, width: 1200, height: 600 },
      floor: SCENE_COLOR,
      scene: { width: 1280, height: 640 },
      mask: MASK,
    });
  });

  it('a background still loading hands none: the floor shows grey alone until it arrives', () => {
    const view = { background: BACKGROUND, sceneSize: SCENE };

    expect(exploredWashInputOf(view, NOTHING_LOADED, MASK).background).toBeNull();
  });

  it('a scene without a background hands none, with the floor color the grid paints', () => {
    const input = exploredWashInputOf({ background: null, sceneSize: SCENE }, MAP_LOADED, MASK);

    expect([input.background, input.floor]).toEqual([null, SCENE_COLOR]);
  });

  it('hands the mask as it is, null included (no memory shown: the wash hides)', () => {
    const view = { background: BACKGROUND, sceneSize: SCENE };

    expect(exploredWashInputOf(view, MAP_LOADED, null).mask).toBeNull();
  });
});
