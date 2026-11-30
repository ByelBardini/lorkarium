import 'pixi.js/advanced-blend-modes';
import { EXPLORED_SUBDIVISION, runsOfMap, type ExploredMap } from '@lorkarium/game-core';
import { BlurFilter, Container, Graphics, Sprite, Texture, type RenderTexture } from 'pixi.js';
import { CELL_WORLD_SIZE, ZOOM_LIMITS, type Point } from './camera';
import type { FogRect, FogView } from './fog-view';
import { SceneRenderTexture } from './scene-render-texture';
import { WALL_LINE_SCREEN_PX } from './wall-view';

const FOG_COLOR = 0x000000;
const PENUMBRA_ALPHA = 0.55;
// The penumbra sheet covers the explored part too: 45% of light × (1 − this) leaves 25%.
const EXPLORED_ALPHA = 1 - 0.25 / (1 - PENUMBRA_ALPHA);
// Every edge of the fog fades over half a cell (world px).
const FADE_WORLD = CELL_WORLD_SIZE / 2;
const SUBCELL_WORLD = CELL_WORLD_SIZE / EXPLORED_SUBDIVISION;
// The known area grows by half a wall line at the farthest zoom: a line on the edge of sight is
// not cut in half, and the back face of a wall (the next room's side) stays out of it.
const KNOWN_GROW_WORLD = WALL_LINE_SCREEN_PX / 2 / ZOOM_LIMITS.min;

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
  private readonly known = new FogSheet({ alpha: 0, fade: false, grow: KNOWN_GROW_WORLD });
  private readonly memory = new ExploredRects();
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

  /** What the viewer sees now or explored (white where known, clear elsewhere), grown by half a
   *  wall line and with no fade, for the last synced fog. Baked only when asked (the player's wall
   *  lines), once per `key`; the empty texture without fog.
   *
   *  Example: `walls.draw(views, doors, zoom, fog.knownArea())` */
  knownArea(): Texture {
    if (!this.synced) return Texture.EMPTY;
    const { fog, renderer } = this.synced;
    this.known.bake(renderer, fog, fog.key, this.knownOpeningsOf(fog));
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

/** A sheet's look: its fog `alpha` (0: clear, the openings drawn white on it), whether its
 *  openings fade (erased through the blur) and how far they `grow` (world px). */
type SheetStyle = Readonly<{ alpha: number; fade?: boolean; grow?: number }>;

type SheetOpenings = Readonly<{
  own: readonly FogAreas[];
  lit: FogAreas;
  /** Opened as they are, with the viewer's tokens (the explored subcells). */
  rects?: readonly FogRect[];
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

  private drawOpenings(fog: FogView, { own, lit, rects = [] }: SheetOpenings): void {
    const { grow = 0 } = this.style;
    this.own.clear();
    for (const areas of own) fillAreas(this.own, areas, grow);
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
