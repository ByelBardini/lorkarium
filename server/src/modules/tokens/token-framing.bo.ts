/** The part of the image a round frame shows: the point at the token's center and the zoom. */
export type Framing = Readonly<{ x: number; y: number; zoom: number }>;

/** What a holder (a token, a form) shows now: its image and how the round frame frames it. */
export type FramedLook = Readonly<{ imageAssetId: string | null; framing: Framing | null }>;

/** What a write may change of it; an absent field keeps what the holder has. */
export type FramingChange = Readonly<{
  imageAssetId?: string | null;
  framing?: Framing | null;
}>;

/** The framing a write leaves on a holder: the one sent, or `null` when the image changes and
 *  none is sent (the framing was of the old image), or the one it had.
 *
 *  Example: `framingAfter({ imageAssetId: a, framing }, { imageAssetId: b }) // null` */
export function framingAfter(current: FramedLook, change: FramingChange): Framing | null {
  const written = framingWrittenBy([current.imageAssetId], change);
  return written === undefined ? current.framing : written;
}

/** The framing one write gives a whole group (a restyle is one style and one event): the one
 *  sent; `null` when the image changes on any of them and none is sent; `undefined` = none is
 *  written.
 *
 *  Example: `framingWrittenBy([a, b], { imageAssetId: a }) // null: b's image changed` */
export function framingWrittenBy(
  images: readonly (string | null)[],
  change: FramingChange,
): Framing | null | undefined {
  if (change.framing !== undefined) return change.framing;
  if (change.imageAssetId === undefined) return undefined;
  return images.every((image) => image === change.imageAssetId) ? undefined : null;
}

/** The change with the framing it writes spelled out: `framing: null` when a new image recenters
 *  the group, so the event says it too (the client applies only what arrives).
 *
 *  Example: `withFramingAfter([a], { imageAssetId: b }) // { imageAssetId: b, framing: null }` */
export function withFramingAfter<Change extends FramingChange>(
  images: readonly (string | null)[],
  change: Change,
): Change {
  const framing = framingWrittenBy(images, change);
  if (framing === undefined) return change;
  return { ...change, framing: framing && roundedFraming(framing) };
}

/** The framing as its columns keep it, the center to 4 places and the zoom to 2: what the write
 *  saves is what its event says (spec §5.5).
 *
 *  Example: `roundedFraming({ x: 0.40123, y: 0.5, zoom: 1.234 }) // { x: 0.4012, y: 0.5, zoom: 1.23 }` */
export function roundedFraming({ x, y, zoom }: Framing): Framing {
  return { x: roundedAt(x, 4), y: roundedAt(y, 4), zoom: roundedAt(zoom, 2) };
}

// Shifting the decimal exponent instead of multiplying: 2.345 * 100 is 234.49999…, which would
// round to 2.34 where the column (and the person) reads 2.35. `toExponential` keeps a tiny value
// parseable (`1e-7` has no plain decimal form to shift).
function roundedAt(value: number, places: number): number {
  const [mantissa, exponent] = value.toExponential().split('e');
  const shifted = Number(`${mantissa}e${Number(exponent) + places}`);
  return Math.round(shifted) / 10 ** places;
}
