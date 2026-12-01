import type { RenderTexture, Texture } from 'pixi.js';
import { NO_PERF_PROBE, type PerfProbe } from '@/lib/perf-probe';
import {
  boxOfOpenings,
  FogSheet,
  patchAround,
  type FogRenderer,
  type MemoryArea,
  type SheetPaint,
} from './fog-sheet';

export type { MemoryArea } from './fog-sheet';

/** The memory of a step: all of it, and what this step `added` to the last (`null`: worked out
 *  again from nothing, so whatever was drawn from the old one has to be redrawn). The shape of
 *  `KnownAreaMemory.of` (`explored-known-area.ts`). */
export type MemoryStep = MemoryArea & Readonly<{ added: MemoryArea | null }>;

type SceneSize = Readonly<{ width: number; height: number }>;
type Drawn = Readonly<{ step: MemoryStep; grow: number; target: RenderTexture }>;

const NO_OPENINGS = { own: [], lit: [] } as const;

/** The explored memory in a texture that only ever takes what is new: a map that only grew draws
 *  its new strips over it (`clear: false`), and with the fade the fog is laid again a reach around
 *  them and the strips near it erased through the blur, clipped there, so old and new fade as one
 *  area. It is baked whole only for the first map, a map that lost subcells, another scene size
 *  or (without fade) another growth. Nothing explored: no texture. With the fade it is the opaque
 *  fog with the memory erased (the dark sheet's; plainly, strip by strip, with the fade turned
 *  off); without, the memory white on clear (the known area's). Each bake counts `fog.bake`.
 *
 *  Example: `const memory = sheet.sync(renderer, fog, rects.of(fog.explored))` */
export class FogMemorySheet {
  private readonly sheet: FogSheet;
  private drawn: Drawn | null = null;

  constructor(style: Readonly<{ fade: boolean }>, probe: PerfProbe = NO_PERF_PROBE) {
    this.sheet = new FogSheet({ alpha: style.fade ? 1 : 0, fade: style.fade }, probe);
  }

  /** Turns the fade on or off ("Névoa leve"; a memory built without it never fades): the next
   *  `sync` bakes the memory whole again, and what grows after is erased plainly over it.
   *
   *  Example: `memory.setFade(!fogLook.light)` */
  setFade(fade: boolean): void {
    const before = this.sheet.fading;
    this.sheet.setFade(fade);
    if (this.sheet.fading !== before) this.drawn = null;
  }

  /** The texture of `step` on a scene of `size`, its openings grown by `grow` (world px); `null`
   *  when nothing is explored. */
  sync(renderer: FogRenderer, size: SceneSize, step: MemoryStep, grow = 0): Texture | null {
    if (step.rects.length === 0 && step.pieces.length === 0) {
      this.drawn = null;
      return null;
    }
    const target = this.sheet.textureOf(size);
    const paint = this.paintOf(step, grow, target);
    if (paint) this.sheet.paint(renderer, size, paint);
    this.drawn = { step, grow, target };
    return target;
  }

  destroy(): void {
    this.sheet.destroy();
  }

  private paintOf(step: MemoryStep, grow: number, target: RenderTexture): SheetPaint | null {
    const { drawn } = this;
    const same = drawn?.grow === grow && drawn.target === target;
    if (same && drawn.step === step) return null;
    if (!same || !step.added) return this.wholeOf(step, grow);
    return this.sheet.fading ? fadedStripsOf(step, step.added) : plainStripsOf(step.added, grow);
  }

  private wholeOf({ rects, pieces }: MemoryStep, grow: number): SheetPaint {
    return {
      clear: true,
      base: null,
      zone: null,
      openings: { ...NO_OPENINGS, rects, pieces, grow },
    };
  }
}

// The fog laid again a reach around the new strips, and every strip the blur there reads.
function fadedStripsOf(step: MemoryStep, added: MemoryArea): SheetPaint | null {
  const changed = boxOfOpenings({ ...NO_OPENINGS, ...added });
  if (!changed) return null;
  const { zone, near } = patchAround(step, changed);
  return { clear: false, base: null, zone, openings: { ...NO_OPENINGS, ...near } };
}

function plainStripsOf(added: MemoryArea, grow: number): SheetPaint | null {
  if (added.rects.length === 0 && added.pieces.length === 0) return null;
  return { clear: false, base: null, zone: null, openings: { ...NO_OPENINGS, ...added, grow } };
}
