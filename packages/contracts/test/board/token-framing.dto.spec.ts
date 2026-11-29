import { describe, expect, it } from 'vitest';
import {
  TOKEN_FRAMING_ZOOM_MAX,
  TOKEN_FRAMING_ZOOM_MIN,
  tokenFramingDto,
} from '../../src/board/token-framing.dto';

const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };

function messagesOf(input: unknown): string[] {
  const result = tokenFramingDto.safeParse(input);
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe('tokenFramingDto', () => {
  it('a face near the top, zoomed 2.2 times, is accepted as sent', () => {
    expect(tokenFramingDto.parse(FACE)).toEqual(FACE);
  });

  it('the zoom goes from 0.84 (the disc on the image short side) to 3', () => {
    expect([TOKEN_FRAMING_ZOOM_MIN, TOKEN_FRAMING_ZOOM_MAX]).toEqual([0.84, 3]);
  });

  it.each([
    { x: 0, y: 0, zoom: 0.84 },
    { x: 1, y: 1, zoom: 3 },
  ])('the edges $x, $y at zoom $zoom are accepted', (framing) => {
    expect(tokenFramingDto.parse(framing)).toEqual(framing);
  });

  it.each([
    ['x', 1.01],
    ['x', -0.01],
    ['y', 1.5],
  ])('%s %s is refused citing the value and the range 0 to 1', (key, value) => {
    expect(messagesOf({ ...FACE, [key]: value })).toEqual([
      expect.stringMatching(new RegExp(`${key} ${value}.*expected 0 to 1`)),
    ]);
  });

  it.each([0.83, 3.1])('zoom %s is refused citing the value and the range 0.84 to 3', (zoom) => {
    expect(messagesOf({ ...FACE, zoom })).toEqual([
      expect.stringMatching(new RegExp(`zoom ${zoom}.*expected 0.84 to 3`)),
    ]);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('a zoom of %s is refused', (zoom) => {
    expect(messagesOf({ ...FACE, zoom })).toHaveLength(1);
  });

  it('an x of NaN is refused', () => {
    expect(messagesOf({ ...FACE, x: Number.NaN })).toHaveLength(1);
  });

  it('a field beyond x, y and zoom is refused', () => {
    expect(messagesOf({ ...FACE, rotation: 90 })).toHaveLength(1);
  });

  it('a framing without zoom is refused', () => {
    expect(messagesOf({ x: 0.5, y: 0.5 })).toHaveLength(1);
  });
});
