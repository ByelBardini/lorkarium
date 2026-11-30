import 'pixi.js/advanced-blend-modes';
import { EXPLORED_SUBDIVISION, runsOfMap, type ExploredMap, type Wall } from '@lorkarium/game-core';
import { BlurFilter, Container, Graphics, Sprite, Texture, type RenderTexture } from 'pixi.js';
import { CELL_WORLD_SIZE, type Point } from './camera';
import { exploredKnownAreaOf } from './explored-known-area';
import type { FogRect, FogView } from './fog-view';
import { SceneRenderTexture, sceneTextureResolution } from './scene-render-texture';
import { WALL_LINE_SCREEN_PX } from './wall-view';

const FOG_COLOR = 0x000000;
const PENUMBRA_ALPHA = 0.55;
// The penumbra sheet covers the explored part too: 45% of light × (1 − this) leaves 25%.
const EXPLORED_ALPHA = 1 - 0.25 / (1 - PENUMBRA_ALPHA);
// Every edge of the fog fades over half a cell (world px).
const FADE_WORLD = CELL_WORLD_SIZE / 2;
const SUBCELL_WORLD = CELL_WORLD_SIZE / EXPLORED_SUBDIVISION;
// The zoom of the known area goes in steps of a quarter octave: rebaked only when the step changes.
const KNOWN_ZOOM_STEPS_PER_OCTAVE = 4;

type FogAreas = FogView['dim'];

/** What the fog bakes its sheets with: the app's renderer, or a fake in the specs. The back
 *  buffer (WebGL only) is what the color wash of the explored sheet blends against. */
export interface FogRenderer {
  render(options: Readonly<{ container: Container; target: RenderTexture; clear: boolean }>): void;
  backBuffer?: { useBackBuffer: boolean };
}

/** The fog on the canvas: three sheets of the scene's size. At 55% with the bright openings
 *  erased; the explored one (to ~75% dark, its color washed out) with what is seen now erased; and
 *  the opaque one with what is seen now and what was explored erased. Each sheet is baked into a
 *  texture when what it reads changes, its openings faded by a blur of half a cell, and shown as a
 *  plain sprite: no mask nor filter on the board. The explored sheet shows twice (a `saturation`
 *  sprite that washes the color under it and a dark one) and only with a memory to show: its blend
 *  needs the WebGL back buffer, turned on only then. Above the board and its tokens, under the
 *  ruler, the handles and the walls. Proven by `pixi-fog-layer.spec.ts` and the e2e.
 *
 *  Example: `fog.sync(view.fog, app.renderer)` */
export class PixiFogLayer {
  readonly container = new Container();
  private readonly dimmed = new FogSheet({ alpha: PENUMBRA_ALPHA });
  private readonly explored = new FogSheet({ alpha: 1 });
  private readonly washed = new Sprite(Texture.EMPTY);
  private readonly dark = new FogSheet({ alpha: 1 });
  // Never shown: the mask of the player's wall lines, so a line on the edge is not cut in half.
  private readonly known = new FogSheet({ alpha: 0, fade: false });
  private readonly memory = new ExploredRects();
  private readonly knownMemory = new KnownMemory();
  private synced: Readonly<{ fog: FogView; renderer: FogRenderer }> | null = null;

  constructor() {
    this.washed.blendMode = 'saturation';
    this.explored.sprite.alpha = EXPLORED_ALPHA;
    const { dimmed, washed, explored, dark } = this;
    this.container.addChild(dimmed.sprite, washed, explored.sprite, dark.sprite);
  }

  sync(fog: FogView | null, renderer: FogRenderer): void {
    this.container.visible = fog !== null;
    this.synced = fog && { fog, renderer };
    const remembers = this.showMemory(fog, renderer);
    if (!fog) return;
    const bright = [fog.bright, fog.blockerHoles.bright];
    this.dimmed.bake(renderer, fog, fog.sightKey, { own: bright, lit: fog.lit.bright });
    if (remembers) this.explored.bake(renderer, fog, fog.sightKey, seenNowOf(fog));
    this.washed.texture = this.explored.sprite.texture;
    this.dark.bake(renderer, fog, fog.key, this.knownOpeningsOf(fog));
  }

  /** What the viewer sees now or explored (white where known, clear elsewhere), with no fade, for
   *  the last synced fog. The explored subcells stop at the walls in them, and everything grows by
   *  half a wall line at `zoom`: a line on the edge of sight shows whole, while the back face of a
   *  wall and the end of a wall crossing it stay under the line itself. Baked only when asked (the
   *  player's wall lines), once per `key` and zoom step; the empty texture without fog.
   *
   *  Example: `walls.draw(views, doors, zoom, fog.knownArea(zoom))` */
  knownArea(zoom: number): Texture {
    if (!this.synced) return Texture.EMPTY;
    const { fog, renderer } = this.synced;
    const grow = knownGrowOf(zoom, sceneTextureResolution(fog.width, fog.height));
    const memory = this.knownMemory.of(fog.explored, fog.walls);
    const openings = { ...seenNowOf(fog), rects: memory.rects, pieces: memory.pieces, grow };
    this.known.bake(renderer, fog, `${fog.key}|${grow}`, openings);
    return this.known.sprite.texture;
  }

  destroy(): void {
    this.dimmed.destroy();
    this.explored.destroy();
    this.dark.destroy();
    this.known.destroy();
  }

  private knownOpeningsOf(fog: FogView): SheetOpenings {
    return { ...seenNowOf(fog), rects: this.memory.of(fog.explored) };
  }

  private showMemory(fog: FogView | null, renderer: FogRenderer): boolean {
    const remembers = fog !== null && this.memory.of(fog.explored).length > 0;
    this.washed.visible = remembers;
    this.explored.sprite.visible = remembers;
    if (renderer.backBuffer) renderer.backBuffer.useBackBuffer = remembers;
    return remembers;
  }
}

function seenNowOf(fog: FogView): SheetOpenings {
  return { own: [fog.dim, fog.blockerHoles.dim], lit: fog.lit.dim };
}

// Half a wall line at `zoom` (rounded up to its step: a hair thinner, never past the line), and
// never under half a texel of the scene texture, or the edge would not reach the line at all.
function knownGrowOf(zoom: number, resolution: number): number {
  const steps = Math.ceil(Math.log2(zoom) * KNOWN_ZOOM_STEPS_PER_OCTAVE);
  const stepped = 2 ** (steps / KNOWN_ZOOM_STEPS_PER_OCTAVE);
  return Math.max(WALL_LINE_SCREEN_PX / 2 / stepped, 0.5 / resolution);
}

/** A sheet's look: its fog `alpha` (0: clear, the openings drawn white on it) and whether its
 *  openings fade (erased through the blur). */
type SheetStyle = Readonly<{ alpha: number; fade?: boolean }>;

type SheetOpenings = Readonly<{
  own: readonly FogAreas[];
  lit: FogAreas;
  /** Opened as they are, with the viewer's tokens (the explored subcells). */
  rects?: readonly FogRect[];
  /** Opened as they are too (the explored subcells a wall crosses, cut at it). */
  pieces?: FogAreas;
  /** How far every opening grows (world px; absent: not at all). */
  grow?: number;
}>;

// One sheet baked into a texture: the fog color with (own ∪ holes ∪ bodies ∪ rects) ∪
// (lit ∩ sight lines) erased out of it, through the fade; or, without fade, those drawn white.
class FogSheet {
  readonly sprite = new Sprite(Texture.EMPTY);
  private readonly drawing = new Container();
  private readonly sheet = new Graphics();
  private readonly openings = new Container();
  private readonly own = new Graphics();
  private readonly lit = new Graphics();
  private readonly sightLines = new Graphics();
  // Drawn smaller on a big scene: a blurred edge does not show in the fog.
  private readonly target = new SceneRenderTexture();
  // The children draw plainly into the blur; its last pass erases them out of the sheet.
  private readonly fade = new BlurFilter({ resolution: 'inherit' });
  private baked: string | null = null;

  constructor(private readonly style: SheetStyle) {
    this.fade.blendMode = 'erase';
    this.openings.addChild(this.own, this.lit, this.sightLines);
    this.lit.mask = this.sightLines;
    this.drawing.addChild(this.sheet, this.openings);
  }

  bake(renderer: FogRenderer, fog: FogView, key: string, openings: SheetOpenings): void {
    if (this.baked === key) return;
    this.baked = key;
    const target = this.target.of(fog.width, fog.height);
    const { alpha, fade = true } = this.style;
    this.sheet.clear();
    if (alpha > 0) this.sheet.rect(0, 0, fog.width, fog.height).fill({ color: FOG_COLOR, alpha });
    this.drawOpenings(fog, openings);
    this.fade.strength = FADE_WORLD * target.source.resolution;
    this.openings.filters = fade ? [this.fade] : null;
    renderer.render({ container: this.drawing, target, clear: true });
    this.openings.filters = null;
    this.sprite.texture = target;
  }

  destroy(): void {
    this.target.destroy();
    this.fade.destroy();
  }

  private drawOpenings(fog: FogView, openings: SheetOpenings): void {
    const { own, lit, rects = [], pieces = [], grow = 0 } = openings;
    this.own.clear();
    for (const areas of [...own, pieces]) fillAreas(this.own, areas, grow);
    fillHoles(this.own, fog.holes, grow);
    fillHoles(this.own, rects, grow);
    fillAreas(this.lit.clear(), lit, grow);
    fillAreas(this.sightLines.clear(), fog.sightLines, grow);
  }
}

// The explored subcells as rectangles (one per strip), worked out once per map.
class ExploredRects {
  private map: ExploredMap | null = null;
  private rects: readonly FogRect[] = [];

  of(map: ExploredMap | null): readonly FogRect[] {
    if (map === this.map) return this.rects;
    this.map = map;
    this.rects = map ? runsOfMap(map).map(rectOfRun) : [];
    return this.rects;
  }
}

type KnownMemoryArea = ReturnType<typeof exploredKnownAreaOf>;
const NO_MEMORY: KnownMemoryArea = { rects: [], pieces: [] };

// The explored subcells cut at the walls (the known area), worked out once per map and walls.
class KnownMemory {
  private read: Readonly<{ map: ExploredMap | null; walls: readonly Wall[] }> | null = null;
  private area = NO_MEMORY;

  of(map: ExploredMap | null, walls: readonly Wall[]): KnownMemoryArea {
    if (this.read?.map === map && this.read.walls === walls) return this.area;
    this.read = { map, walls };
    this.area = map ? exploredKnownAreaOf(map, walls) : NO_MEMORY;
    return this.area;
  }
}

function rectOfRun([row, start, length]: readonly [number, number, number]): FogRect {
  const y = row * SUBCELL_WORLD;
  return { x: start * SUBCELL_WORLD, y, width: length * SUBCELL_WORLD, height: SUBCELL_WORLD };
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
