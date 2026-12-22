// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { squareImage } from '@/lib/square-image';

class BitmapFake {
  closed = false;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  close(): void {
    this.closed = true;
  }
}

class CanvasContextFake {
  readonly drawn: unknown[][] = [];
  drawImage(...args: unknown[]): void {
    this.drawn.push(args);
  }
}

function stubCanvas(bitmap: BitmapFake, result: Blob | null) {
  const context = new CanvasContextFake();
  const sizes: number[][] = [];
  vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done: BlobCallback,
  ) {
    sizes.push([this.width, this.height]);
    done(result);
  });
  return { context, sizes };
}

describe('squareImage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('stretches the whole image over a square of its longer side', async () => {
    const bitmap = new BitmapFake(512, 256);
    const squared = new Blob(['x'], { type: 'image/webp' });
    const { context, sizes } = stubCanvas(bitmap, squared);

    expect(await squareImage(new Blob())).toBe(squared);
    expect(sizes).toEqual([[512, 512]]);
    expect(context.drawn).toEqual([[bitmap, 0, 0, 512, 512]]);
    expect(bitmap.closed).toBe(true);
  });

  it('stops at the side the server keeps for a token', async () => {
    const { sizes } = stubCanvas(new BitmapFake(4000, 2000), new Blob());

    await squareImage(new Blob());

    expect(sizes).toEqual([[1024, 1024]]);
  });

  it('refuses when the canvas gives no image', async () => {
    stubCanvas(new BitmapFake(2, 1), null);

    await expect(squareImage(new Blob())).rejects.toMatchObject({
      message: expect.stringContaining('2 px canvas'),
    });
  });
});
