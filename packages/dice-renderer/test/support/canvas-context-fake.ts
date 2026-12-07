import { vi } from 'vitest';

/** One `fillText` as the canvas received it, with the font in force and its x. */
export interface CanvasTextCall {
  readonly text: string;
  readonly font: string;
  readonly x: number;
}

/** A linear gradient as the canvas built it: the line and its color stops in order. */
export class CanvasGradientFake {
  readonly stops: [number, string][] = [];

  constructor(readonly line: readonly [number, number, number, number]) {}

  addColorStop(offset: number, color: string): void {
    this.stops.push([offset, color]);
  }
}

/** The subset of a 2D context the dice textures draw with, recording what was drawn, since
 *  jsdom has no canvas: fills, gradients, texts with their font, images, clips, strokes and the
 *  `lineTo` segments of the strokes. */
export class CanvasContextFake {
  font = '';
  fillStyle: string | CanvasGradientFake = '';
  strokeStyle = '';
  lineWidth = 1;
  textAlign = '';
  textBaseline = '';
  readonly texts: CanvasTextCall[] = [];
  readonly gradients: CanvasGradientFake[] = [];
  readonly fills: (string | CanvasGradientFake)[] = [];
  readonly images: unknown[] = [];
  clips = 0;
  /** Texts written while a clip was still in force (a clip not undone by its `restore`). */
  clippedTexts = 0;
  strokes = 0;
  /** `lineTo` segments of the paths that were stroked (filled paths do not count). */
  lineSegments = 0;
  private pathSegments = 0;
  private openClips = 0;
  private readonly savedClips: number[] = [];

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradientFake {
    const gradient = new CanvasGradientFake([x0, y0, x1, y1]);
    this.gradients.push(gradient);
    return gradient;
  }

  fillRect(): void {
    this.fills.push(this.fillStyle);
  }

  fill(): void {
    this.fills.push(this.fillStyle);
  }

  fillText(text: string, x: number): void {
    this.texts.push({ text, font: this.font, x });
    if (this.openClips > 0) this.clippedTexts += 1;
  }

  drawImage(image: unknown): void {
    this.images.push(image);
  }

  clip(): void {
    this.clips += 1;
    this.openClips += 1;
  }

  strokeText(): void {}

  stroke(): void {
    this.strokes += 1;
    this.lineSegments += this.pathSegments;
  }

  lineTo(): void {
    this.pathSegments += 1;
  }

  beginPath(): void {
    this.pathSegments = 0;
  }

  moveTo(): void {}
  closePath(): void {}
  clearRect(): void {}
  arc(): void {}
  save(): void {
    this.savedClips.push(this.openClips);
  }

  restore(): void {
    this.openClips = this.savedClips.pop() ?? 0;
  }
  translate(): void {}
  rotate(): void {}
}

/** The recorded context of a canvas the code drew on; throws if it never asked for one. */
export type CanvasContextOf = (canvas: unknown) => CanvasContextFake;

/** Makes every canvas of the document answer `getContext('2d')` with a recording fake, one
 *  per canvas, and returns the lookup by canvas. Restore with `vi.restoreAllMocks()`.
 *
 *  Example: `const contextOf = installCanvasContextFake(); contextOf(texture.image).texts` */
export function installCanvasContextFake(): CanvasContextOf {
  const byCanvas = new WeakMap<object, CanvasContextFake>();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    const context = byCanvas.get(this) ?? new CanvasContextFake();
    byCanvas.set(this, context);
    return context as unknown as CanvasRenderingContext2D;
  });
  return (canvas) => {
    const context = canvas instanceof HTMLCanvasElement ? byCanvas.get(canvas) : undefined;
    if (context !== undefined) return context;
    throw new Error(`No 2D context was drawn on ${String(canvas)}: expected a canvas of the dice.`);
  };
}
