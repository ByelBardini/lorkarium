import {
  TOKEN_FRAMING_ZOOM_MAX,
  TOKEN_FRAMING_ZOOM_MIN,
  type TokenFrameDto,
  type TokenFramingDto,
} from '@lorkarium/contracts';
import { ROUND_RADIUS_SHARE } from '@lorkarium/game-core';

export type FramingSize = Readonly<{ width: number; height: number }>;

/** Where the image sits inside the token's rectangle, in px from its top-left corner. */
export type FramedBox = Readonly<{ x: number; y: number; width: number; height: number }>;

/** A crop area as react-easy-crop gives it: percents of the image, from its top-left corner. */
export type CropAreaPercent = Readonly<{ x: number; y: number; width: number; height: number }>;

/** Where the image sits in a round thumbnail, as CSS percents of the thumbnail. */
export type FaceStyle = Readonly<{ left: string; top: string; width: string; height: string }>;

const CENTERED: TokenFramingDto = { x: 0.5, y: 0.5, zoom: 1 };

/** Where the image sits in a token of `token` px: whole inside it (`square`, contain, the framing
 *  ignored), or covering the disc (`round`) zoomed by the framing with its point `(x, y)` on the
 *  token center (`null`: centered, zoom 1). The fit is made on a square and stretched with the
 *  token; a framing that would uncover the disc is held at the edge.
 *
 *  Example: `framedArtBox('round', { width: 300, height: 420 }, { width: 64, height: 64 }, null) // { x: 0, y: -12.8, width: 64, height: 89.6 }` */
export function framedArtBox(
  frame: TokenFrameDto,
  image: FramingSize,
  token: FramingSize,
  framing: TokenFramingDto | null,
): FramedBox {
  if (frame === 'square') return containBox(image, token);
  const held = heldFraming(framing ?? CENTERED, image);
  const unit = unitCoverOf(image, held.zoom);
  const width = unit.width * token.width;
  const height = unit.height * token.height;
  return {
    x: token.width / 2 - held.x * width,
    y: token.height / 2 - held.y * height,
    width,
    height,
  };
}

/** The crop area (percents of the image) whose circle is the token's disc under `framing`.
 *
 *  Example: `cropAreaOfFraming(null, { width: 300, height: 420 }) // { x: 8, y: 20, width: 84, height: 60 }` */
export function cropAreaOfFraming(
  framing: TokenFramingDto | null,
  image: FramingSize,
): CropAreaPercent {
  const held = heldFraming(framing ?? CENTERED, image);
  const unit = unitCoverOf(image, held.zoom);
  const halfX = ROUND_RADIUS_SHARE / unit.width;
  const halfY = ROUND_RADIUS_SHARE / unit.height;
  return {
    x: 100 * (held.x - halfX),
    y: 100 * (held.y - halfY),
    width: 200 * halfX,
    height: 200 * halfY,
  };
}

/** The framing whose disc is the circle of `area`, held to the zoom range and to an image that
 *  covers the disc.
 *
 *  Example: `framingOfCropArea({ x: 8, y: 20, width: 84, height: 60 }, { width: 300, height: 420 }) // { x: 0.5, y: 0.5, zoom: 1 }` */
export function framingOfCropArea(area: CropAreaPercent, image: FramingSize): TokenFramingDto {
  const sidePx = (area.width / 100) * image.width;
  const zoom = (2 * ROUND_RADIUS_SHARE * Math.min(image.width, image.height)) / sidePx;
  const x = (area.x + area.width / 2) / 100;
  const y = (area.y + area.height / 2) / 100;
  return heldFraming({ x, y, zoom }, image);
}

/** Where the image sits in a round thumbnail that shows the token's disc, so the face is the one
 *  on the board.
 *
 *  Example: `<img style={{ position: 'absolute', ...faceStyleOf(framing, { width: 300, height: 420 }) }} />` */
export function faceStyleOf(framing: TokenFramingDto, image: FramingSize): FaceStyle {
  const held = heldFraming(framing, image);
  const unit = unitCoverOf(image, held.zoom);
  const width = unit.width / (2 * ROUND_RADIUS_SHARE);
  const height = unit.height / (2 * ROUND_RADIUS_SHARE);
  return {
    left: percentOf(0.5 - held.x * width),
    top: percentOf(0.5 - held.y * height),
    width: percentOf(width),
    height: percentOf(height),
  };
}

/** Whether two framings place the image the same way, compared by value.
 *
 *  Example: `sameFraming(before.framing, after.framing) // true for two { x: 0.5, y: 0.2, zoom: 2 }` */
export function sameFraming(
  before: TokenFramingDto | null,
  after: TokenFramingDto | null,
): boolean {
  if (!before || !after) return before === after;
  return before.x === after.x && before.y === after.y && before.zoom === after.zoom;
}

/** The framing of the image a token shows: a bar phase image is another image, shown centered.
 *
 *  Example: `shownFramingOf(token) // null while a phase image shows` */
export function shownFramingOf(
  token: Readonly<{ framing: TokenFramingDto | null; phaseImageAssetId?: string | null }>,
): TokenFramingDto | null {
  return token.phaseImageAssetId ? null : token.framing;
}

function containBox(image: FramingSize, token: FramingSize): FramedBox {
  const scale = Math.min(1 / image.width, 1 / image.height);
  const width = image.width * scale * token.width;
  const height = image.height * scale * token.height;
  return { x: (token.width - width) / 2, y: (token.height - height) / 2, width, height };
}

// The image on a token of side 1: the cover (its short side is the side) times the zoom.
function unitCoverOf(image: FramingSize, zoom: number): FramingSize {
  const scale = zoom / Math.min(image.width, image.height);
  return { width: image.width * scale, height: image.height * scale };
}

function heldFraming(framing: TokenFramingDto, image: FramingSize): TokenFramingDto {
  const zoom = clamp(framing.zoom, TOKEN_FRAMING_ZOOM_MIN, TOKEN_FRAMING_ZOOM_MAX);
  const unit = unitCoverOf(image, zoom);
  const marginX = ROUND_RADIUS_SHARE / unit.width;
  const marginY = ROUND_RADIUS_SHARE / unit.height;
  return {
    x: clamp(framing.x, marginX, 1 - marginX),
    y: clamp(framing.y, marginY, 1 - marginY),
    zoom,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function percentOf(share: number): string {
  return `${share * 100}%`;
}
