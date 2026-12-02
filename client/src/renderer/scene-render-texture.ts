import { RenderTexture } from 'pixi.js';
import { CELL_WORLD_SIZE } from './camera';

// A scene of 100 cells at 64 px is 6400 px a side (~164 MB in RGBA) and past the GPU's texture
// limit: what covers the whole scene is drawn smaller, and a blurred edge does not show.
const SCENE_TEXTURE_SIDE_MAX = 2048;

/** A texture the size of the scene, at a resolution that keeps its longest side within 2048 px
 *  and, given a density, at most `texelsPerCell` texels per cell: the openings of the fog and the
 *  tint of the lights are drawn into one. A new scene size or density makes a new texture and
 *  frees the old one.
 *
 *  Example: `renderer.render({ container, target: sceneTexture.of(width, height, 8), clear: true })` */
export class SceneRenderTexture {
  private texture: RenderTexture | null = null;
  private density: number | undefined;

  of(width: number, height: number, texelsPerCell?: number): RenderTexture {
    if (this.texture && this.fits(width, height, texelsPerCell)) return this.texture;
    this.texture?.destroy(true);
    const resolution = sceneTextureResolution(width, height, texelsPerCell);
    this.texture = RenderTexture.create({ width, height, resolution });
    this.density = texelsPerCell;
    return this.texture;
  }

  destroy(): void {
    this.texture?.destroy(true);
    this.texture = null;
  }

  private fits(width: number, height: number, texelsPerCell: number | undefined): boolean {
    const { texture } = this;
    return texture?.width === width && texture.height === height && this.density === texelsPerCell;
  }
}

/** The resolution a scene texture of this size is drawn at: 1, or less on a scene past 2048 px,
 *  or less still with a density of `texelsPerCell` texels per cell (the least of the three).
 *
 *  Example: `sceneTextureResolution(6400, 6400, 12)` → 0.1875 (without the density: 0.32) */
export function sceneTextureResolution(
  width: number,
  height: number,
  texelsPerCell?: number,
): number {
  const capped = Math.min(1, SCENE_TEXTURE_SIDE_MAX / Math.max(width, height));
  if (texelsPerCell === undefined) return capped;
  return Math.min(capped, texelsPerCell / CELL_WORLD_SIZE);
}
