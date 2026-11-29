import { describe, expect, it } from 'vitest';
import {
  NO_FRAMING_PO,
  framingColumnsOf,
  framingDtoOf,
} from '../../../src/modules/tokens/token-framing.mapper';

describe('framingDtoOf', () => {
  it('the three columns null read as no framing (centered at zoom 1)', () => {
    expect(framingDtoOf({ framingX: null, framingY: null, framingZoom: null })).toBeNull();
  });

  it('the numeric columns arrive as text and become numbers', () => {
    const columns = { framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' };

    expect(framingDtoOf(columns)).toEqual({ x: 0.5, y: 0.23, zoom: 2.2 });
  });

  it.each([
    ['x', { framingX: null, framingY: '0.2300', framingZoom: '2.20' }],
    ['zoom', { framingX: '0.5000', framingY: '0.2300', framingZoom: null }],
  ])('a row with %s null (outside the CHECK) reads as no framing', (_column, columns) => {
    expect(framingDtoOf(columns)).toBeNull();
  });
});

describe('framingColumnsOf', () => {
  it('no framing writes the three columns null', () => {
    expect(framingColumnsOf(null)).toEqual({ framingX: null, framingY: null, framingZoom: null });
    expect(NO_FRAMING_PO).toEqual({ framingX: null, framingY: null, framingZoom: null });
  });

  it('the center is kept to 4 places and the zoom to 2, rounded half up', () => {
    expect(framingColumnsOf({ x: 0.123456, y: 0.5, zoom: 2.345 })).toEqual({
      framingX: '0.1235',
      framingY: '0.5000',
      framingZoom: '2.35',
    });
  });

  it.each([
    [1.005, '1.01'],
    [2.675, '2.68'],
  ])('a zoom of %s, a binary just below its half, still rounds up to %s', (zoom, expected) => {
    expect(framingColumnsOf({ x: 0.5, y: 0.5, zoom }).framingZoom).toBe(expected);
  });

  it('the edges of the range are written as they are', () => {
    expect(framingColumnsOf({ x: 0, y: 1, zoom: 3 })).toEqual({
      framingX: '0.0000',
      framingY: '1.0000',
      framingZoom: '3.00',
    });
  });

  it('what is written reads back as the framing sent', () => {
    const framing = { x: 0.3125, y: 0.18, zoom: 1.75 };

    expect(framingDtoOf(framingColumnsOf(framing))).toEqual(framing);
  });
});
