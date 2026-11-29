import { describe, expect, it } from 'vitest';
import { artBox, artPlacement, flipSigns } from '@/renderer/token-art';

const PORTRAIT = { width: 400, height: 600 };
const SQUARE_64 = { width: 64, height: 64 };

describe('artBox', () => {
  it('a square frame fits a 400×600 image whole in 64 px: 42.67 × 64, centered', () => {
    const box = artBox('square', PORTRAIT, SQUARE_64);

    expect(box.width).toBeCloseTo(42.67, 2);
    expect(box.height).toBe(64);
    expect(box.x).toBeCloseTo(10.67, 2);
    expect(box.y).toBe(0);
  });

  it('a round frame covers the token with the same image: 64 × 96, 16 px above', () => {
    expect(artBox('round', PORTRAIT, SQUARE_64)).toEqual({ x: 0, y: -16, width: 64, height: 96 });
  });

  it('a square image fills a square token exactly', () => {
    expect(artBox('square', { width: 1024, height: 1024 }, { width: 128, height: 128 })).toEqual({
      x: 0,
      y: 0,
      width: 128,
      height: 128,
    });
  });
});

describe('artBox on a stretched token', () => {
  it('a square image on a 128 × 64 token stretches with it (a side handle stretches the image)', () => {
    const box = artBox('square', { width: 512, height: 512 }, { width: 128, height: 64 });
    expect(box).toEqual({ x: 0, y: 0, width: 128, height: 64 });
  });

  it('a 400×600 portrait on a 128 × 128 token keeps its proportion, centered', () => {
    const box = artBox('square', PORTRAIT, { width: 128, height: 128 });
    expect(box.width).toBeCloseTo(85.33, 2);
    expect(box.height).toBe(128);
  });
});

describe('flipSigns', () => {
  it('flipping horizontally mirrors x only', () => {
    expect(flipSigns(true, false)).toEqual({ x: -1, y: 1 });
  });

  it('no flip keeps both signs positive, and both flips mirror both', () => {
    expect(flipSigns(false, false)).toEqual({ x: 1, y: 1 });
    expect(flipSigns(true, true)).toEqual({ x: -1, y: -1 });
  });
});

describe('artPlacement', () => {
  it('a round 400 × 600 image flipped on x scales by -0.16 and 0.16, centered on the token', () => {
    const placement = artPlacement(
      { frame: 'round', framing: null, flipX: true, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );

    expect(placement).toEqual({ x: 0, y: 0, scaleX: -0.16, scaleY: 0.16 });
  });

  it('a square image on a token two cells wide sits in its middle, stretched with it', () => {
    const placement = artPlacement(
      { frame: 'square', framing: null, flipX: false, flipY: true },
      { width: 100, height: 100 },
      { width: 128, height: 64 },
    );

    expect(placement).toEqual({ x: 0, y: 0, scaleX: 1.28, scaleY: -0.64 });
  });
});

describe('artPlacement with a framing', () => {
  const FACE = { x: 0.5, y: 0.25, zoom: 2 };

  it('a round 400 × 600 image framed on (0.5, 0.25) at zoom 2 moves its center down and scales by 2', () => {
    // cover × 2: 128 × 192; the point 0.25 of its height (48 px) on the token center, so the
    // image center (96 px) sits 48 px below it
    const placement = artPlacement(
      { frame: 'round', framing: FACE, flipX: false, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );

    expect(placement.x).toBeCloseTo(0, 9);
    expect(placement.y).toBeCloseTo(48, 9);
    expect(placement.scaleX).toBeCloseTo(0.32, 9);
    expect(placement.scaleY).toBeCloseTo(0.32, 9);
  });

  it('the square frame ignores the framing: the image fits whole, centered', () => {
    const framed = artPlacement(
      { frame: 'square', framing: FACE, flipX: false, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );
    const plain = artPlacement(
      { frame: 'square', framing: null, flipX: false, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );

    expect(framed).toEqual(plain);
  });

  it('flipped on x, the framed picture is mirrored around the token center', () => {
    // framed on x 0.3: the image center sits 25.6 px right of the token center; mirrored, left
    const framing = { ...FACE, x: 0.3 };
    const upright = artPlacement(
      { frame: 'round', framing, flipX: false, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );
    const placement = artPlacement(
      { frame: 'round', framing, flipX: true, flipY: false },
      PORTRAIT,
      SQUARE_64,
    );

    expect(upright.x).toBeCloseTo(25.6, 9);
    expect(placement.x).toBeCloseTo(-25.6, 9);
    expect(placement.y).toBeCloseTo(48, 9);
    expect(placement.scaleX).toBeCloseTo(-0.32, 9);
    expect(placement.scaleY).toBeCloseTo(0.32, 9);
  });
});
