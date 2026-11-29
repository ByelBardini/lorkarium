import type { TokenFramingDto } from '@lorkarium/contracts';
import { roundedFraming } from './token-framing.bo';
import type { TokenFramingPo } from './tokens.po';

/** The three framing columns of a round frame left centered: written whole to clear it. */
export const NO_FRAMING_PO: TokenFramingPo = Object.freeze({
  framingX: null,
  framingY: null,
  framingZoom: null,
});

/** The saved framing columns (the `numeric` arrives as text) → the wire; any of them null reads
 *  as no framing (centered at zoom 1).
 *
 *  Example: `framingDtoOf({ framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' }) // { x: 0.5, y: 0.23, zoom: 2.2 }` */
export function framingDtoOf(columns: TokenFramingPo): TokenFramingDto | null {
  const { framingX, framingY, framingZoom } = columns;
  if (framingX === null || framingY === null || framingZoom === null) return null;
  return { x: Number(framingX), y: Number(framingY), zoom: Number(framingZoom) };
}

/** A framing as sent → the three columns: the center to 4 places, the zoom to 2; `null` clears
 *  the three.
 *
 *  Example: `framingColumnsOf({ x: 0.123456, y: 0.5, zoom: 2.345 }) // { framingX: '0.1235', framingY: '0.5000', framingZoom: '2.35' }` */
export function framingColumnsOf(framing: TokenFramingDto | null): TokenFramingPo {
  if (framing === null) return NO_FRAMING_PO;
  const { x, y, zoom } = roundedFraming(framing);
  return { framingX: x.toFixed(4), framingY: y.toFixed(4), framingZoom: zoom.toFixed(2) };
}
