import {
  BlurFilter,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Texture,
  type RenderTexture,
} from 'pixi.js';
import type { PerfProbe } from '@/lib/perf-probe';
import { CELL_WORLD_SIZE, type Point } from './camera';
import type { FogRect, FogView } from './fog-view';
import { SceneRenderTexture } from './scene-render-texture';

const FOG_COLOR = 0x000000;
// Every edge of the fog fades over half a cell (world px).
const FADE_WORLD = CELL_WORLD_SIZE / 2;
/** How far the fade's blur reaches from an edge (world px): the `BlurFilter` pads twice its
 *  strength. A pixel farther than this from every opening is untouched by them. */
export const FADE_REACH = 2 * FADE_WORLD;
/** Texels per cell of a sheet that fades: the blur of half a cell (32 world px, ~4 texels of this
 *  texture) hides the stairs of its edge, and it blurs ~6.5× fewer texels than the 2048 px cap on a scene of 100 cells. More
 *  texels do not make the edge smoother: the texture stretched over the scene is what smooths it
 *  (bilinear), and 12 texels with 2 passes strayed further from the old edge (6.9/255) than 8 with
 *  3 (1.0/255) — the user's call, 2026-12-01. A sheet without the fade stays whole: its edge would
 *  show the stairs. */
export const FADE_TEXELS_PER_CELL = 8;

export type FogAreas = FogView['dim'];

/** What the fog bakes its sheets with: the app's renderer, or a fake in the specs. */
export interface FogRenderer {
  render(options: Readonly<{ container: Container; target: RenderTexture; clear: boolean }>): void;
}

/** A sheet's look: its fog `alpha` (0: clear, the openings drawn white on it) and whether its
 *  openings fade (erased through the blur). */
export type SheetStyle = Readonly<{ alpha: number; fade?: boolean }>;

/** What a sheet opens, in world px. */
export type SheetOpenings = Readonly<{
  own: readonly FogAreas[];
  lit: FogAreas;
  /** Where `lit` opens (absent: nowhere). */
  sightLines?: FogAreas;
  /** Opened as they are: the viewer's tokens. */
  holes?: readonly FogRect[];
  /** Opened as they are too (the explored subcells). */
  rects?: readonly FogRect[];
  /** Opened as they are too (the explored subcells a wall crosses, cut at it). */
  pieces?: FogAreas;
  /** How far every opening grows (world px; absent: not at all). */
  grow?: number;
}>;

/** The explored memory as a sheet reads it: whole rectangles and pieces cut at the walls. */
export type MemoryArea = Readonly<{ rects: readonly FogRect[]; pieces: FogAreas }>;

/** One bake: whether the texture is `clear`ed first, a `base` texture copied under everything,
 *  the `zone` redrawn (the fog laid again there and the openings clipped to it; `null`: the whole
 *  sheet, or nothing over a base) and the `openings`. */
export type SheetPaint = Readonly<{
  clear: boolean;
  base: Texture | null;
  zone: FogRect | null;
  openings: SheetOpenings;
}>;

/** A memory baked apart (`FogMemorySheet`) that a sheet copies under what is seen now. */
export type SheetMemory = Readonly<{ texture: Texture; area: MemoryArea }>;

type SceneSize = Readonly<{ width: number; height: number }>;

/** One sheet of the fog baked into a texture of the scene's size: the fog color with
 *  (own ∪ holes ∪ rects ∪ pieces) ∪ (lit ∩ sight lines) erased out of it, through the fade or,
 *  with it turned off (`setFade`), plainly; a clear sheet (alpha 0) draws them white. The blur runs only on the box of the openings (or of the
 *  zone) a reach around. The parts of its drawing carry a `label` (`fog-base`, `fog-patch`,
 *  `fog-ground`, `fog-openings`, `fog-own`), which is how the specs read a bake. Each bake counts
 *  `fog.bake`.
 *
 *  Example: `sheet.bake(renderer, fog, fog.key, seenNow, { texture: memory, area })` */
export class FogSheet {
  readonly sprite = new Sprite(Texture.EMPTY);
  private readonly drawing = new Container();
  private readonly base = new Sprite({ texture: Texture.EMPTY, label: 'fog-base' });
  private readonly clip = new Graphics();
  private readonly patch = new Container({ label: 'fog-patch' });
  private readonly ground = new Graphics({ label: 'fog-ground' });
  private readonly openings = new Container({ label: 'fog-openings' });
  private readonly own = new Graphics({ label: 'fog-own' });
  private readonly lit = new Graphics();
  private readonly sightLines = new Graphics();
  // Drawn smaller on a big scene: a blurred edge does not show in the fog.
  private readonly target = new SceneRenderTexture();
  // The children draw plainly into the blur; its last pass erases them out of the sheet. Three
  // passes: each samples 5 spaced taps, so 2 leave steps across the edge (4.1/255 off the old
  // edge) and the third smooths them (1.0/255); a 4th adds nothing (the user's call, 2026-12-01).
  private readonly fade = new BlurFilter({ resolution: 'inherit', quality: 3 });
  private baked: string | null = null;
  private fades: boolean;

  constructor(
    private readonly style: SheetStyle,
    private readonly probe: PerfProbe,
  ) {
    this.fades = style.fade !== false;
    this.fade.blendMode = 'erase';
    this.openings.addChild(this.own, this.lit, this.sightLines);
    this.lit.mask = this.sightLines;
    this.patch.addChild(this.ground, this.openings);
    this.drawing.addChild(this.base, this.clip, this.patch);
  }

  /** Whether the openings fade now: a sheet built without the fade never does. */
  get fading(): boolean {
    return this.fades;
  }

  /** Turns the fade on or off ("Névoa leve"): the next `bake` draws again even with the same key.
   *  Without it the openings cut the fog plainly (`erase`); a clear sheet keeps them white.
   *
   *  Example: `sheet.setFade(!fogLook.light)` */
  setFade(fade: boolean): void {
    const fades = fade && this.style.fade !== false;
    if (fades === this.fades) return;
    this.fades = fades;
    this.baked = null;
  }

  /** Bakes what `fog` shows now, over a copy of `memory` when there is one, once per `key`. */
  bake(
    renderer: FogRenderer,
    fog: FogView,
    key: string,
    openings: SheetOpenings,
    memory: SheetMemory | null = null,
  ): void {
    if (this.baked === key) return;
    this.baked = key;
    const seen = { ...openings, holes: fog.holes, sightLines: fog.sightLines };
    this.paint(renderer, fog, memory ? this.overMemory(seen, memory) : plainPaintOf(seen));
  }

  /** Bakes `paint` into the texture of a scene of `size`, and shows it. */
  paint(renderer: FogRenderer, size: SceneSize, paint: SheetPaint): RenderTexture {
    this.probe.count('fog.bake');
    const target = this.textureOf(size);
    this.drawBase(paint.base);
    this.drawGround(size, paint);
    this.drawOpenings(paint.openings);
    this.openings.blendMode = !this.fades && this.style.alpha > 0 ? 'erase' : 'normal';
    this.openings.filters = this.fadeOver(paint);
    renderer.render({ container: this.drawing, target, clear: paint.clear });
    this.openings.filters = null;
    this.sprite.texture = target;
    return target;
  }

  /** The texture this sheet bakes into for a scene of `size` (a new one when the size changes, or
   *  when the fade turns on or off: only a sheet that fades is drawn at `FADE_TEXELS_PER_CELL`). */
  textureOf(size: SceneSize): RenderTexture {
    const density = this.fades ? FADE_TEXELS_PER_CELL : undefined;
    return this.target.of(size.width, size.height, density);
  }

  destroy(): void {
    this.target.destroy();
    this.fade.destroy();
  }

  // With the fade, only a reach around what is seen now differs from the memory: that zone is
  // laid again and opened with the memory near it, so the edges blur as one area.
  private overMemory(seen: SheetOpenings, { texture, area }: SheetMemory): SheetPaint {
    const changed = this.fades ? boxOfOpenings(seen) : null;
    if (!changed) return { clear: true, base: texture, zone: null, openings: seen };
    const { zone, near } = patchAround(area, changed);
    const openings = { ...seen, rects: near.rects, pieces: near.pieces };
    return { clear: true, base: texture, zone, openings };
  }

  private drawBase(base: Texture | null): void {
    this.base.texture = base ?? Texture.EMPTY;
    this.base.visible = base !== null;
  }

  // The fog is laid over the zone, or over the whole sheet when nothing is under it (a bake over
  // the texture, `clear: false`, keeps what is there).
  private drawGround(size: SceneSize, { clear, base, zone }: SheetPaint): void {
    this.ground.clear();
    this.clip.clear();
    this.patch.mask = zone
      ? this.clip.rect(zone.x, zone.y, zone.width, zone.height).fill(0xffffff)
      : null;
    const laid = zone ?? (base || !clear ? null : { x: 0, y: 0, ...size });
    const { alpha } = this.style;
    if (!laid || alpha <= 0) return;
    this.ground.rect(laid.x, laid.y, laid.width, laid.height).fill({ color: FOG_COLOR, alpha });
  }

  private drawOpenings(openings: SheetOpenings): void {
    const { own, lit, sightLines = [], holes = [], rects = [], pieces = [], grow = 0 } = openings;
    this.own.clear();
    for (const areas of [...own, pieces]) fillAreas(this.own, areas, grow);
    fillHoles(this.own, holes, grow);
    fillHoles(this.own, rects, grow);
    fillAreas(this.lit.clear(), lit, grow);
    fillAreas(this.sightLines.clear(), sightLines, grow);
  }

  // The blur reads a reach past what changes, so the edges in it fade as in a whole bake.
  private fadeOver({ zone, openings }: SheetPaint): BlurFilter[] | null {
    const changed = zone ?? boxOfOpenings(openings);
    this.openings.filterArea = undefined;
    if (!this.fades || !changed) return null;
    const { x, y, width, height } = grownBy(changed, FADE_REACH);
    this.openings.filterArea = new Rectangle(x, y, width, height);
    // Pixi 8's blur strength is in logical units (world px here), whatever the texture's
    // resolution: the FilterSystem sets `uInputSize = input.source.width` (not `pixelWidth`) and
    // the blur steps `uInputSize.z * uStrength`. Times the resolution, the fade shrank to 4 px.
    this.fade.strength = FADE_WORLD;
    return [this.fade];
  }
}

function plainPaintOf(openings: SheetOpenings): SheetPaint {
  return { clear: true, base: null, zone: null, openings };
}

/** The zone a reach around `changed` (what a change of it can touch) and the part of `area` the
 *  blur of that zone reads (a reach farther).
 *
 *  Example: `patchAround(memory, boxOfOpenings(seenNow)).zone` */
export function patchAround(
  area: MemoryArea,
  changed: FogRect,
): Readonly<{ zone: FogRect; near: MemoryArea }> {
  const zone = grownBy(changed, FADE_REACH);
  const read = grownBy(zone, FADE_REACH);
  const rects = area.rects.filter((rect) => meets(rect, read));
  const pieces = area.pieces.filter((piece) => {
    const box = boxOfPoints(piece);
    return box !== null && meets(box, read);
  });
  return { zone, near: { rects, pieces } };
}

/** The box of everything `openings` opens, grown by its `grow` (`null`: it opens nothing).
 *
 *  Example: `boxOfOpenings({ own: [fog.dim], lit: [] })` */
export function boxOfOpenings(openings: SheetOpenings): FogRect | null {
  const { own, lit, sightLines = [], holes = [], rects = [], pieces = [], grow = 0 } = openings;
  const boxes = [...own, pieces].map(boxOfAreas);
  const litBox = boxOfAreas(lit);
  const sightBox = boxOfAreas(sightLines);
  const seenLit = litBox && sightBox ? overlapOf(litBox, sightBox) : null;
  const box = unionOf([...boxes, seenLit, unionOf(holes), unionOf(rects)]);
  return box && grownBy(box, grow);
}

/** `rect` grown by `by` (world px) on every side.
 *
 *  Example: `grownBy({ x: 64, y: 0, width: 64, height: 16 }, 64)` → `{ x: 0, y: -64, width: 192, height: 144 }` */
export function grownBy({ x, y, width, height }: FogRect, by: number): FogRect {
  return { x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by };
}

function boxOfAreas(areas: FogAreas): FogRect | null {
  return unionOf(areas.map(boxOfPoints));
}

function boxOfPoints(points: readonly Point[]): FogRect | null {
  if (points.length === 0) return null;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    [left, right] = [Math.min(left, x), Math.max(right, x)];
    [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function unionOf(rects: readonly (FogRect | null)[]): FogRect | null {
  let box: FogRect | null = null;
  for (const rect of rects) {
    if (!rect) continue;
    box = box ? spanOf(box, rect) : rect;
  }
  return box;
}

function spanOf(a: FogRect, b: FogRect): FogRect {
  const [left, top] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function overlapOf(a: FogRect, b: FogRect): FogRect | null {
  const [left, top] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right < left || bottom < top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function meets(a: FogRect, b: FogRect): boolean {
  return overlapOf(a, b) !== null;
}

// `grow` (world px) widens each area by a stroke twice as wide around its edge.
function fillAreas(graphics: Graphics, areas: FogAreas, grow: number): void {
  for (const area of areas) {
    if (area.length < 3) continue;
    graphics.poly(area.flatMap(({ x, y }: Point) => [x, y])).fill(0xffffff);
    if (grow > 0) graphics.stroke({ width: 2 * grow, color: 0xffffff, join: 'round' });
  }
}

function fillHoles(graphics: Graphics, holes: readonly FogRect[], grow: number): void {
  for (const { x, y, width, height } of holes) {
    graphics.rect(x - grow, y - grow, width + 2 * grow, height + 2 * grow).fill(0xffffff);
  }
}
