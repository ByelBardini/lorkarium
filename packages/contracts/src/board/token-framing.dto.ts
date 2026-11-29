import { z } from 'zod';

/** The zoom over the "cover" fit of the round frame: 1 = as it was, 3 = the crop dialog's limit.
 *  The disc is 0.84 of the token side (2 × the game-core's `ROUND_RADIUS_SHARE`), so the image
 *  still covers it down to 0.84: the disc then touches the image's short side. */
export const TOKEN_FRAMING_ZOOM_MIN = 0.84;
export const TOKEN_FRAMING_ZOOM_MAX = 3;

// NaN goes through to the refine so the refusal cites it.
function boundedNumberDto(key: string, min: number, max: number): z.ZodType<number> {
  return z.union([z.number(), z.nan()]).superRefine((value, context) => {
    if (Number.isFinite(value) && value >= min && value <= max) return;
    context.addIssue({
      code: 'custom',
      message: `${key} ${value} is invalid; expected ${min} to ${max}`,
    });
  });
}

/** Which part of the image the round frame shows: `x`/`y` (fractions of the image width and
 *  height) is the point at the center of the token, and `zoom` multiplies the cover fit. The
 *  image stays intact; `null` beside it means centered at zoom 1. Only the round frame uses it.
 *
 *  Example: `tokenFramingDto.parse({ x: 0.5, y: 0.23, zoom: 2.2 })` */
export const tokenFramingDto = z.strictObject({
  x: boundedNumberDto('x', 0, 1),
  y: boundedNumberDto('y', 0, 1),
  zoom: boundedNumberDto('zoom', TOKEN_FRAMING_ZOOM_MIN, TOKEN_FRAMING_ZOOM_MAX),
});
export type TokenFramingDto = z.infer<typeof tokenFramingDto>;
