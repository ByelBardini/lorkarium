import type { TokenFrameDto, TokenFramingDto } from '@lorkarium/contracts';
import { framedArtBox } from '@/lib/token-framing';

export type ArtImageSize = Readonly<{ width: number; height: number }>;

/** Where the image sits inside the token's rectangle, in world px from its top-left corner. */
export type ArtBox = Readonly<{ x: number; y: number; width: number; height: number }>;

/** How the image fits a token of `token` px: whole inside it (`square`, contain: a cut-out PNG
 *  keeps its tips), or filling the ellipse (`round`, cover: the ellipse it fills trims the overflow). The fit is
 *  made on a square and then stretched with the token, so a token stretched by one side stretches
 *  its image and one scaled by a corner keeps it.
 *
 *  Example: `artBox('square', { width: 400, height: 600 }, { width: 64, height: 64 }) // { x: 10.67, y: 0, width: 42.67, height: 64 }` */
export function artBox(frame: TokenFrameDto, image: ArtImageSize, token: ArtImageSize): ArtBox {
  return framedArtBox(frame, image, token, null);
}

/** Where the image's center sits from the token's center, and the scale that takes the image's
 *  px to the token's (signed by the flips): what the sprite and the round fill both apply. The
 *  round frame is placed by its framing; a flip mirrors the framed picture around the token
 *  center, so the face chosen stays in the disc.
 *
 *  Example: `artPlacement({ frame: 'round', framing: null, flipX: true, flipY: false }, { width: 400, height: 600 }, { width: 64, height: 64 }) // { x: 0, y: 0, scaleX: -0.16, scaleY: 0.16 }` */
export function artPlacement(
  art: Readonly<{
    frame: TokenFrameDto;
    framing: TokenFramingDto | null;
    flipX: boolean;
    flipY: boolean;
  }>,
  image: ArtImageSize,
  token: ArtImageSize,
): ArtPlacement {
  const box = framedArtBox(art.frame, image, token, art.framing);
  const signs = flipSigns(art.flipX, art.flipY);
  return {
    x: mirrored(box.x + box.width / 2 - token.width / 2, signs.x),
    y: mirrored(box.y + box.height / 2 - token.height / 2, signs.y),
    scaleX: (signs.x * box.width) / image.width,
    scaleY: (signs.y * box.height) / image.height,
  };
}

export type ArtPlacement = Readonly<{ x: number; y: number; scaleX: number; scaleY: number }>;

// `0 - offset`, never `-1 * offset`: a centered image stays at +0, not -0.
function mirrored(offset: number, sign: number): number {
  return sign < 0 ? 0 - offset : offset;
}

/** The scale signs that mirror the image (the flips of the right-click menu).
 *
 *  Example: `flipSigns(true, false) // { x: -1, y: 1 }` */
export function flipSigns(flipX: boolean, flipY: boolean): Readonly<{ x: number; y: number }> {
  return { x: flipX ? -1 : 1, y: flipY ? -1 : 1 };
}
