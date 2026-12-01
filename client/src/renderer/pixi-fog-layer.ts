import 'pixi.js/advanced-blend-modes';
import {
  EXPLORED_SUBDIVISION,
  newRunsOf,
  runsOfMap,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';
import { Container, Sprite, Texture } from 'pixi.js';
import { NO_PERF_PROBE, type PerfProbe } from '@/lib/perf-probe';
import { CELL_WORLD_SIZE } from './camera';
import { exploredOnlyGrew, KnownAreaMemory } from './explored-known-area';
import { FogMemorySheet, type MemoryStep } from './fog-memory-sheet';
import { FogSheet, type FogRenderer, type SheetMemory, type SheetOpenings } from './fog-sheet';
import type { FogRect, FogView } from './fog-view';
import { sceneTextureResolution } from './scene-render-texture';
import { WALL_LINE_SCREEN_PX } from './wall-view';

const PENUMBRA_ALPHA = 0.55;
// The penumbra sheet covers the explored part too: 45% of light × (1 − this) leaves 25%.
const EXPLORED_ALPHA = 1 - 0.25 / (1 - PENUMBRA_ALPHA);
const SUBCELL_WORLD = CELL_WORLD_SIZE / EXPLORED_SUBDIVISION;
// The zoom of the known area goes in steps of a quarter octave: rebaked only when the step changes.
const KNOWN_ZOOM_STEPS_PER_OCTAVE = 4;

export type { FogRenderer } from './fog-sheet';

/** How the fog looks: its edges `fade` (the blur) and the explored part's color is washed out
 *  (`wash`, the `saturation` sprite over the WebGL back buffer). "Névoa leve" turns both off. */
export type FogLook = Readonly<{ fade: boolean; wash: boolean }>;

const FULL_LOOK: FogLook = { fade: true, wash: true };

/** The fog on the canvas: three sheets of the scene's size. At 55% with the bright openings
 *  erased; the explored one (to ~75% dark, its color washed out) with what is seen now erased; and
 *  the opaque one with what is seen now and what was explored erased. Each sheet is baked into a
 *  texture when what it reads changes, its openings faded by a blur of half a cell that runs only
 *  a reach around them, and shown as a plain sprite: no mask nor filter on the board. The memory
 *  of the opaque sheet accumulates in a texture of its own (`FogMemorySheet`) that takes only the
 *  new strips; the opaque sheet copies it and opens what is seen now over it, so a step costs what
 *  was walked, not what was ever explored. The explored sheet shows twice (a `saturation` sprite
 *  that washes the color under it and a dark one) and only with a memory to show: its blend needs
 *  the WebGL back buffer, turned on only then. Above the board and its tokens, under the ruler,
 *  the handles and the walls. Every bake counts `fog.bake` on the probe, and the back buffer
 *  switch is gauged as `fog.backBuffer` (the `?perf=1` panel). `setLook` turns the fade and the
 *  wash off ("Névoa leve"). Proven by `pixi-fog-layer.spec.ts`, `pixi-fog-layer-look.spec.ts` and
 *  the e2e.
 *
 *  Example: `new PixiFogLayer(probe).sync(view.fog, app.renderer)` */
export class PixiFogLayer {
  readonly container = new Container();
  private readonly dimmed: FogSheet;
  private readonly explored: FogSheet;
  private readonly washed = new Sprite(Texture.EMPTY);
  private readonly dark: FogSheet;
  private readonly darkMemory: FogMemorySheet;
  // Never shown: the mask of the player's wall lines, so a line on the edge is not cut in half.
  private readonly known: FogSheet;
  private readonly knownMemory: FogMemorySheet;
  private readonly memory = new ExploredRects();
  private readonly knownArea_ = new KnownAreaMemory();
  private synced: Readonly<{ fog: FogView; renderer: FogRenderer }> | null = null;
  private look = FULL_LOOK;

  constructor(private readonly probe: PerfProbe = NO_PERF_PROBE) {
    this.dimmed = new FogSheet({ alpha: PENUMBRA_ALPHA }, probe);
    this.explored = new FogSheet({ alpha: 1 }, probe);
    this.dark = new FogSheet({ alpha: 1 }, probe);
    this.darkMemory = new FogMemorySheet({ fade: true }, probe);
    this.known = new FogSheet({ alpha: 0, fade: false }, probe);
    this.knownMemory = new FogMemorySheet({ fade: false }, probe);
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
    const step = this.memory.of(fog.explored);
    const memory = memoryOf(this.darkMemory.sync(renderer, fog, step), step);
    this.dark.bake(renderer, fog, fog.key, seenNowOf(fog), memory);
  }

  /** Takes `look` from the next `sync` on: another fade bakes every sheet and the memory again
   *  (once); the wash only shows (and the back buffer only turns on) with `wash`. Safe before
   *  any `sync`.
   *
   *  Example: `fog.setLook({ fade: false, wash: false })` */
  setLook(look: FogLook): void {
    this.look = look;
    for (const sheet of [this.dimmed, this.explored, this.dark, this.darkMemory]) {
      sheet.setFade(look.fade);
    }
  }

  /** What the viewer sees now or explored (white where known, clear elsewhere), with no fade, for
   *  the last synced fog. The explored subcells stop at the walls in them, and everything grows by
   *  half a wall line at `zoom`: a line on the edge of sight shows whole, while the back face of a
   *  wall and the end of a wall crossing it stay under the line itself. The memory accumulates in
   *  a texture of its own (redrawn whole on a new zoom step). Baked only when asked (the player's
   *  wall lines), once per `key` and zoom step; the empty texture without fog.
   *
   *  Example: `walls.draw(views, doors, zoom, fog.knownArea(zoom))` */
  knownArea(zoom: number): Texture {
    if (!this.synced) return Texture.EMPTY;
    const { fog, renderer } = this.synced;
    const grow = knownGrowOf(zoom, sceneTextureResolution(fog.width, fog.height));
    const step = this.knownArea_.of(fog.explored, fog.walls);
    const memory = memoryOf(this.knownMemory.sync(renderer, fog, step, grow), step);
    this.known.bake(renderer, fog, `${fog.key}|${grow}`, { ...seenNowOf(fog), grow }, memory);
    return this.known.sprite.texture;
  }

  destroy(): void {
    for (const sheet of [this.dimmed, this.explored, this.dark, this.known]) sheet.destroy();
    this.darkMemory.destroy();
    this.knownMemory.destroy();
  }

  private showMemory(fog: FogView | null, renderer: FogRenderer): boolean {
    const remembers = fog !== null && this.memory.of(fog.explored).rects.length > 0;
    const washes = remembers && this.look.wash;
    this.washed.visible = washes;
    this.explored.sprite.visible = remembers;
    if (renderer.backBuffer) renderer.backBuffer.useBackBuffer = washes;
    this.probe.gauge('fog.backBuffer', washes ? 1 : 0);
    return remembers;
  }
}

function seenNowOf(fog: FogView): SheetOpenings {
  return { own: [fog.dim, fog.blockerHoles.dim], lit: fog.lit.dim };
}

function memoryOf(texture: Texture | null, area: MemoryStep): SheetMemory | null {
  return texture && { texture, area };
}

// Half a wall line at `zoom` (rounded up to its step: a hair thinner, never past the line), and
// never under half a texel of the scene texture, or the edge would not reach the line at all.
function knownGrowOf(zoom: number, resolution: number): number {
  const steps = Math.ceil(Math.log2(zoom) * KNOWN_ZOOM_STEPS_PER_OCTAVE);
  const stepped = 2 ** (steps / KNOWN_ZOOM_STEPS_PER_OCTAVE);
  return Math.max(WALL_LINE_SCREEN_PX / 2 / stepped, 0.5 / resolution);
}

const NO_STEP: MemoryStep = { rects: [], pieces: [], added: null };

// The explored subcells as rectangles (one per strip), worked out once per map: a map that only
// grew adds the rectangles of its new strips alone.
class ExploredRects {
  private map: ExploredMap | null = null;
  private step = NO_STEP;

  of(map: ExploredMap | null): MemoryStep {
    if (map === this.map) return this.step;
    const before = this.map;
    this.map = map;
    this.step = map ? this.stepTo(before, map) : NO_STEP;
    return this.step;
  }

  private stepTo(before: ExploredMap | null, map: ExploredMap): MemoryStep {
    if (!before || !exploredOnlyGrew(before, map)) {
      return { rects: runsOfMap(map).map(rectOfRun), pieces: [], added: null };
    }
    const rects = newRunsOf(before, map).map(rectOfRun);
    return { rects: [...this.step.rects, ...rects], pieces: [], added: { rects, pieces: [] } };
  }
}

function rectOfRun([row, start, length]: ExploredRun): FogRect {
  const y = row * SUBCELL_WORLD;
  return { x: start * SUBCELL_WORLD, y, width: length * SUBCELL_WORLD, height: SUBCELL_WORLD };
}
