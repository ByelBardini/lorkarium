import type { TokenStyleDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import {
  framingAfter,
  framingWrittenBy,
  roundedFraming,
  withFramingAfter,
} from '../../../src/modules/tokens/token-framing.bo';

const IMAGE_A = '1f0a9b8c-7d6e-4f5a-8b3c-2d1e0f9a8b7c';
const IMAGE_B = '2a1b0c9d-8e7f-4a6b-9c4d-3e2f1a0b9c8d';
const FACE = { x: 0.5, y: 0.2, zoom: 2.2 };
const OTHER_FACE = { x: 0.3, y: 0.7, zoom: 1.5 };
const FRAMED_A = { imageAssetId: IMAGE_A, framing: FACE };

describe('framingAfter', () => {
  it('a new image without a framing recenters the token (null)', () => {
    expect(framingAfter(FRAMED_A, { imageAssetId: IMAGE_B })).toBeNull();
  });

  it('a new image with its framing keeps the framing sent', () => {
    expect(framingAfter(FRAMED_A, { imageAssetId: IMAGE_B, framing: OTHER_FACE })).toEqual(
      OTHER_FACE,
    );
  });

  it('the same image again keeps the framing it had', () => {
    expect(framingAfter(FRAMED_A, { imageAssetId: IMAGE_A })).toEqual(FACE);
  });

  it('a framing without an image is written as sent', () => {
    expect(framingAfter(FRAMED_A, { framing: OTHER_FACE })).toEqual(OTHER_FACE);
  });

  it('a change naming neither keeps the framing (absent writes nothing)', () => {
    expect(framingAfter(FRAMED_A, {})).toEqual(FACE);
  });

  it('taking the image away recenters the token (null)', () => {
    expect(framingAfter(FRAMED_A, { imageAssetId: null })).toBeNull();
  });

  it('framing null recenters even with the same image', () => {
    expect(framingAfter(FRAMED_A, { imageAssetId: IMAGE_A, framing: null })).toBeNull();
  });
});

describe('framingWrittenBy', () => {
  it('a group where one token had another image is recentered whole (one style, one event)', () => {
    expect(framingWrittenBy([IMAGE_A, IMAGE_B], { imageAssetId: IMAGE_A })).toBeNull();
  });

  it('a group that all had the image already writes nothing', () => {
    expect(framingWrittenBy([IMAGE_A, IMAGE_A], { imageAssetId: IMAGE_A })).toBeUndefined();
  });

  it('a change without image nor framing writes nothing', () => {
    const roundFrame: TokenStyleDto = { frame: 'round' };
    expect(framingWrittenBy([IMAGE_A], roundFrame)).toBeUndefined();
  });
});

describe('withFramingAfter', () => {
  it('a restyle with a new image gains framing null and keeps the rest of the style', () => {
    expect(withFramingAfter([IMAGE_A], { imageAssetId: IMAGE_B, frame: 'round' })).toEqual({
      imageAssetId: IMAGE_B,
      frame: 'round',
      framing: null,
    });
  });

  // Regression: the event carried 0.40123… while the columns kept 0.4012 (e2e of phase 8, 2026-11-29).
  it('a framing sent past the columns comes back as the columns keep it', () => {
    const sent: TokenStyleDto = { framing: { x: 0.40123, y: 0.5, zoom: 1.234 } };
    expect(withFramingAfter([IMAGE_A], sent)).toEqual({
      framing: { x: 0.4012, y: 0.5, zoom: 1.23 },
    });
  });

  it('a style that writes no framing comes back without the key', () => {
    const flip: TokenStyleDto = { flipX: true };
    expect(withFramingAfter([IMAGE_A], flip)).toEqual({ flipX: true });
  });
});

describe('roundedFraming', () => {
  it.each([
    [
      { x: 0.40123, y: 0.99995, zoom: 1.234 },
      { x: 0.4012, y: 1, zoom: 1.23 },
    ],
    [
      { x: 0.00005, y: 0.12345, zoom: 2.345 },
      { x: 0.0001, y: 0.1235, zoom: 2.35 },
    ],
    [
      { x: 1e-7, y: 0.5, zoom: 2.675 },
      { x: 0, y: 0.5, zoom: 2.68 },
    ],
  ])('%o keeps the center to 4 places and the zoom to 2: %o', (sent, kept) => {
    expect(roundedFraming(sent)).toEqual(kept);
  });
});
