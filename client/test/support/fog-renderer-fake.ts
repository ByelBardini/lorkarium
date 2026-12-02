import {
  BlurFilter,
  Graphics,
  Rectangle,
  type Container,
  type Filter,
  type RenderTexture,
  type Sprite,
} from 'pixi.js';
import type { ExploredMap } from '@lorkarium/game-core';
import type { FogRect, FogView } from '@/renderer/fog-view';
import type { FogRenderer, PixiFogLayer } from '@/renderer/pixi-fog-layer';

/** One `render` of a fog sheet into its texture, as it was at that moment. */
export type FogBake = Readonly<{
  container: Container;
  target: RenderTexture;
  clear: boolean;
  /** The filters on the openings while this bake ran (the fade). */
  fade: readonly Filter[];
  /** Where the fade ran (`filterArea` of the openings; `null`: around all that was drawn). */
  filterArea: FogRect | null;
  /** The zone the bake was clipped to (the mask of the patch; `null`: none). */
  clip: FogRect | null;
  /** The rectangles opened (the explored strips and the viewer's token holes). */
  rects: readonly FogRect[];
  /** The blend of the openings: `erase` when they cut the fog without the fade. */
  openingsBlend: string;
  /** Whether fog was laid under the openings (`fog-ground` drawn). */
  groundLaid: boolean;
  /** The `resolution` of the target texture at that moment. */
  resolution: number;
  /** The `quality` (passes) of the fade's blur (`null`: no blur). */
  blurQuality: number | null;
}>;

/** The GPU without WebGL: keeps every bake (`render` into a texture) the fog asks for, as it was
 *  drawn. */
export class FogRendererFake implements FogRenderer {
  readonly bakes: FogBake[] = [];

  render({ container, target, clear }: Parameters<FogRenderer['render']>[0]): void {
    const openings = fogPartOf(container, 'fog-openings');
    const filters = openings.filters;
    const fade = Array.isArray(filters) ? [...filters] : [];
    const filterArea = openings.filterArea ? rectOf(openings.filterArea) : null;
    const clip = clipOf(container);
    const ground = fogPartOf(container, 'fog-ground') as Graphics;
    this.bakes.push({
      container,
      target,
      clear,
      fade,
      filterArea,
      clip,
      rects: rectsOf(container),
      openingsBlend: openings.blendMode,
      groundLaid: ground.context.instructions.length > 0,
      resolution: target.source.resolution,
      blurQuality: blurQualityOf(fade),
    });
  }
}

function blurQualityOf(fade: readonly Filter[]): number | null {
  const blur = fade.find((filter): filter is BlurFilter => filter instanceof BlurFilter);
  return blur ? blur.quality : null;
}

/** The texels `bake` blurs with the fade: its `filterArea` inside the texture (the whole texture
 *  without one), at the texture's resolution. What the GPU pays per pass of the blur. */
export function blurredTexelsOf({ fade, filterArea, target, resolution }: FogBake): number {
  if (fade.length === 0) return 0;
  if (!filterArea) return target.source.pixelWidth * target.source.pixelHeight;
  const { x, y, width, height } = filterArea;
  const across = Math.min(x + width, target.width) - Math.max(x, 0);
  const down = Math.min(y + height, target.height) - Math.max(y, 0);
  return Math.max(across, 0) * Math.max(down, 0) * resolution ** 2;
}

/** A labeled part of a fog sheet's drawing (`fog-ground`, `fog-openings`, `fog-own`). */
export function fogPartOf(container: Container, label: string): Container {
  const part = container.getChildByLabel(label, true);
  if (!part) throw new Error(`expected a "${label}" in the fog sheet, got none`);
  return part;
}

function clipOf(container: Container): FogRect | null {
  const patch = fogPartOf(container, 'fog-patch');
  if (!(patch.mask instanceof Graphics)) return null;
  const { minX, minY, maxX, maxY } = patch.mask.bounds;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

type ShapedInstruction = Readonly<{
  action: string;
  data: { path?: { shapePath: { shapePrimitives: { shape: unknown }[] } } };
}>;

function rectsOf(container: Container): FogRect[] {
  const own = fogPartOf(container, 'fog-own') as Graphics;
  const instructions = own.context.instructions as unknown as ShapedInstruction[];
  return instructions
    .filter(({ action }) => action === 'fill')
    .flatMap(({ data }) => data.path?.shapePath.shapePrimitives ?? [])
    .map(({ shape }) => shape)
    .filter((shape): shape is Rectangle => shape instanceof Rectangle)
    .map(rectOf);
}

function rectOf({ x, y, width, height }: FogRect): FogRect {
  return { x, y, width, height };
}

/** `rect` grown by `by` (world px) on every side: what a reach around it covers. */
export function grown({ x, y, width, height }: FogRect, by: number): FogRect {
  return { x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by };
}

/** The last bake into the texture `sprite` shows. */
export function lastBakeInto(renderer: FogRendererFake, sprite: Sprite): FogBake {
  const bake = renderer.bakes.findLast(({ target }) => target === sprite.texture);
  if (!bake) throw new Error('expected a bake into the sprite shown, got none');
  return bake;
}

/** How many masks are set under `node`, itself included. */
export function masksUnder(node: Container): number {
  const own = node.mask || (node.effects?.length ?? 0) > 0 ? 1 : 0;
  return node.children.reduce((count, child) => count + masksUnder(child), own);
}

/** How many filters are set under `node`, itself included. */
export function filtersUnder(node: Container): number {
  const own = Array.isArray(node.filters) ? node.filters.length : node.filters ? 1 : 0;
  return node.children.reduce((count, child) => count + filtersUnder(child), own);
}

// What the viewer sees now in every fog of the specs: one square of two cells.
const SEEN_SQUARE = [
  { x: 64, y: 64 },
  { x: 192, y: 64 },
  { x: 192, y: 192 },
];
// The same walls in every fog, as the board view hands them (by identity).
const NO_WALLS: FogView['walls'] = [];

/** A fog of a scene `size` px wide and high where the viewer sees one square (64–192 px), with
 *  `explored` as the memory; the keys follow the sight and the memory, as the board view's do. */
export function fogViewOf(
  sightKey: string,
  size = 640,
  explored: ExploredMap | null = null,
): FogView {
  return {
    width: size,
    height: size,
    dim: [SEEN_SQUARE],
    bright: [SEEN_SQUARE],
    holes: [],
    lit: { bright: [], dim: [] },
    sightLines: [],
    blockerHoles: { bright: [], dim: [] },
    walls: NO_WALLS,
    explored,
    sightKey,
    key: `${sightKey}|${explored ? explored.bits.join() : ''}`,
  };
}

/** The three sprites of the fog layer, bottom to top. */
export function fogSheetsOf(fog: PixiFogLayer): Record<'dimmed' | 'explored' | 'dark', Sprite> {
  const sprites = fog.container.children as Sprite[];
  const [dimmed, explored, dark] = sprites;
  if (sprites.length !== 3 || !dimmed || !explored || !dark) {
    throw new Error(`expected three fog sprites, got ${sprites.length}`);
  }
  return { dimmed, explored, dark };
}

/** A renderer that also offers the WebGL back buffer switch, to prove nothing turns it on. */
export class BackBufferRendererFake extends FogRendererFake {
  readonly backBuffer = { useBackBuffer: false };
}
