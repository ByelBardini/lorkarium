import { TOKEN_FRAMING_ZOOM_MIN } from '@lorkarium/contracts';
import { ROUND_RADIUS_SHARE } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  cropAreaOfFraming,
  faceStyleOf,
  framedArtBox,
  framingOfCropArea,
  sameFraming,
  shownFramingOf,
} from '@/lib/token-framing';

const PORTRAIT = { width: 300, height: 420 };
const TOKEN_64 = { width: 64, height: 64 };
const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };

describe('framedArtBox', () => {
  it('round without framing covers the token centered, as the board always did', () => {
    // cover: 300 is the short side, so 64 × 89.6, 12.8 px above
    const box = framedArtBox('round', PORTRAIT, TOKEN_64, null);

    expect(box.x).toBeCloseTo(0, 9);
    expect(box.y).toBeCloseTo(-12.8, 9);
    expect(box.width).toBeCloseTo(64, 9);
    expect(box.height).toBeCloseTo(89.6, 9);
  });

  it('round at the smallest zoom, 0.84, makes the short side the disc diameter', () => {
    const box = framedArtBox('round', PORTRAIT, TOKEN_64, { x: 0.5, y: 0.5, zoom: 0.84 });

    expect(box.width).toBeCloseTo(53.76, 9);
    expect(box.x).toBeCloseTo(5.12, 9);
  });

  it('round with zoom 2.2 is 2.2× as wide and puts the point (0.5, 0.23) on the token center', () => {
    const box = framedArtBox('round', PORTRAIT, TOKEN_64, FACE);

    expect(box.width).toBeCloseTo(140.8, 9);
    expect(box.height).toBeCloseTo(197.12, 9);
    expect(box.x + 0.5 * box.width).toBeCloseTo(32, 9);
    expect(box.y + 0.23 * box.height).toBeCloseTo(32, 9);
  });

  it('on a 128 × 64 token the framed box stretches with the token, as artBox does', () => {
    const box = framedArtBox('round', PORTRAIT, { width: 128, height: 64 }, FACE);

    expect(box.width).toBeCloseTo(281.6, 9);
    expect(box.height).toBeCloseTo(197.12, 9);
    expect(box.x + 0.5 * box.width).toBeCloseTo(64, 9);
    expect(box.y + 0.23 * box.height).toBeCloseTo(32, 9);
  });

  it('square ignores the framing: the image fits whole, centered (contain)', () => {
    const box = framedArtBox('square', PORTRAIT, TOKEN_64, FACE);

    expect(box.width).toBeCloseTo(45.714, 3);
    expect(box.height).toBe(64);
    expect(box.x).toBeCloseTo(9.143, 3);
    expect(box.y).toBe(0);
  });

  it('a framing at the very top edge is held where the image still covers the disc', () => {
    // zoom 1: the image is 1.4 token tall; the disc (radius 0.42) needs y ≥ 0.42 / 1.4 = 0.3
    const box = framedArtBox('round', PORTRAIT, TOKEN_64, { x: 0.5, y: 0, zoom: 1 });

    expect(box.y).toBeCloseTo(32 - 0.42 * 64, 9);
  });
});

describe('cropAreaOfFraming and framingOfCropArea', () => {
  it('centered without zoom, the circle is 84% of the short side, in the middle', () => {
    const area = cropAreaOfFraming(null, PORTRAIT);

    expect(area.width).toBeCloseTo(84, 9);
    expect(area.height).toBeCloseTo(60, 9);
    expect(area.x).toBeCloseTo(8, 9);
    expect(area.y).toBeCloseTo(20, 9);
  });

  it('the area is square in px: the circle of the dialog is the disc of the token', () => {
    const area = cropAreaOfFraming(FACE, PORTRAIT);

    expect((area.width / 100) * PORTRAIT.width).toBeCloseTo(
      (area.height / 100) * PORTRAIT.height,
      9,
    );
    expect((area.width / 100) * PORTRAIT.width).toBeCloseTo((0.84 * 300) / 2.2, 9);
  });

  it.each([
    ['the face', FACE],
    ['the centre', { x: 0.5, y: 0.5, zoom: 1 }],
    ['a corner at full zoom', { x: 0.2, y: 0.8, zoom: 3 }],
  ])('%s goes to the crop area and back with an error under 1e-6', (_, framing) => {
    const back = framingOfCropArea(cropAreaOfFraming(framing, PORTRAIT), PORTRAIT);

    expect(back.x).toBeCloseTo(framing.x, 6);
    expect(back.y).toBeCloseTo(framing.y, 6);
    expect(back.zoom).toBeCloseTo(framing.zoom, 6);
  });

  it('an area past the left edge of the image is held until the image covers the disc', () => {
    const framing = framingOfCropArea({ x: -10, y: 20, width: 84, height: 60 }, PORTRAIT);

    expect(cropAreaOfFraming(framing, PORTRAIT).x).toBeCloseTo(0, 9);
    expect(framing.zoom).toBeCloseTo(1, 9);
  });

  it('an area as wide as the image is the smallest zoom, 0.84: the disc on the short side', () => {
    const whole = framingOfCropArea({ x: 0, y: 0, width: 100, height: 71.43 }, PORTRAIT);

    expect(whole.zoom).toBeCloseTo(0.84, 9);
  });

  it('an area wider than the image is held at zoom 0.84; one too small at zoom 3', () => {
    const wide = framingOfCropArea({ x: -5, y: 0, width: 110, height: 78.57 }, PORTRAIT);
    const tiny = framingOfCropArea({ x: 45, y: 45, width: 10, height: 7.14 }, PORTRAIT);

    expect(wide.zoom).toBe(0.84);
    expect(tiny.zoom).toBe(3);
  });

  it('the smallest zoom of the contract is the disc of the game-core, 2 × its radius share', () => {
    expect(TOKEN_FRAMING_ZOOM_MIN).toBeCloseTo(2 * ROUND_RADIUS_SHARE, 9);
  });
});

describe('faceStyleOf', () => {
  it('centered without zoom, the face shows the disc: the image 1/0.84 of the face wide', () => {
    const style = faceStyleOf({ x: 0.5, y: 0.5, zoom: 1 }, PORTRAIT);

    expect(parseFloat(style.width)).toBeCloseTo(100 / 0.84, 6);
    expect(parseFloat(style.height)).toBeCloseTo(140 / 0.84, 6);
    expect(parseFloat(style.left)).toBeCloseTo(50 - 50 / 0.84, 6);
    expect(parseFloat(style.top)).toBeCloseTo(50 - 70 / 0.84, 6);
    expect(style.width.endsWith('%')).toBe(true);
  });

  it('with zoom 2.2 on the face, the point (0.5, 0.23) sits in the middle of the face', () => {
    const style = faceStyleOf(FACE, PORTRAIT);

    expect(parseFloat(style.left) + 0.5 * parseFloat(style.width)).toBeCloseTo(50, 6);
    expect(parseFloat(style.top) + 0.23 * parseFloat(style.height)).toBeCloseTo(50, 6);
    expect(parseFloat(style.width)).toBeCloseTo((2.2 * 100) / 0.84, 6);
  });
});

describe('sameFraming', () => {
  it('two framings with the same values are the same; null only matches null', () => {
    expect(sameFraming(FACE, { ...FACE })).toBe(true);
    expect(sameFraming(FACE, { ...FACE, zoom: 2 })).toBe(false);
    expect(sameFraming(null, null)).toBe(true);
    expect(sameFraming(null, FACE)).toBe(false);
  });
});

describe('shownFramingOf', () => {
  it('the token image takes its framing; a bar phase image is shown centered', () => {
    expect(shownFramingOf({ phaseImageAssetId: null, framing: FACE })).toEqual(FACE);
    expect(shownFramingOf({ phaseImageAssetId: 'phase', framing: FACE })).toBeNull();
    expect(shownFramingOf({ framing: FACE })).toEqual(FACE);
  });
});
