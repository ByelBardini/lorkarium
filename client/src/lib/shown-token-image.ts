import type { TokenDto } from '@lorkarium/contracts';

/** What of a token decides the image it shows: its own, and the one of its phase, if any. */
export type ShownImageSource = Pick<TokenDto, 'imageAssetId'> &
  Partial<Pick<TokenDto, 'phaseImageAssetId'>>;

/** The image a token shows now: the one of the phase its main bar is in (resolved by the server),
 *  else its own (`null` = the disc of initials).
 *
 *  Example: `shownTokenImageOf({ imageAssetId: dragon, phaseImageAssetId: hurt }) // hurt` */
export function shownTokenImageOf(token: ShownImageSource): string | null {
  return token.phaseImageAssetId ?? token.imageAssetId;
}
