import type { DieKind, DieShape } from '@lorkarium/game-core';
import type { CustomFaceInput, CustomFaceSkin, CustomSymbolInput } from './dice-roll-input';
import { faceColorBandsOf } from './face-color-bands';

export const DICE_FONT_FAMILY = '"Hanken Grotesk Variable", system-ui, sans-serif';
// Shares of the skin canvas. The face UV puts the widest axis on the canvas, so a d20 triangle
// keeps only the middle (inradius = a quarter of the side): label and image stay inside it.
const FACE_LABEL_SHARE = 0.3;
const FACE_IMAGE_SHARE = 0.34;
// A plain d4 number is 0.6 of the inradius tall on a plane 1 / 0.72 of that (three-dice-meshes),
// 0.55 of the way from the center to its corner (die-geometry).
const CORNER_LABEL_PER_INRADIUS = 0.6 / 0.72;
const CORNER_LABEL_REACH = 0.55;
const CORNER_IMAGE_PER_LABEL = 1.2;
// Over bands of any color the label needs a heavier rim than the plain numbers.
const SKIN_TEXT_OUTLINE = 'rgba(0,0,0,0.75)';
// Steps of the bisection that places a band edge by area: 2^-40 of the face, far below a pixel.
const BAND_EDGE_STEPS = 40;
// The d4 tips are clipped a little past the face edge, so filtering at the edge finds no gap.
const TIP_BLEED = 1.08;
const TIP_LINE_COLOR = 'rgba(0,0,0,0.45)';
// A d4 face has no reading frame of its own: its tips are banded at 135° on the canvas.
const CORNER_BAND_DIRECTION: CanvasPoint = { x: Math.SQRT1_2, y: Math.SQRT1_2 };

/** A point on a skin canvas, in pixels (y down); also a direction on it.
 *
 *  Example: `{ x: 128, y: 28 }` */
export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

/** A color band resolved to `#rrggbb`, ready for the canvas. */
export interface PaintedBand {
  readonly color: string;
  readonly fraction: number;
}

/** What is written over the bands: label, count mark (1 = none) and its ink. */
export interface FaceLabelPainting {
  readonly label: string;
  readonly times: number;
  readonly numberColor: string;
}

/** The bands of a face and the face outline on the canvas, which the bands share by area. */
export interface FaceBandsPainting {
  readonly bands: readonly PaintedBand[];
  readonly outline: readonly CanvasPoint[];
}

/** One d4 corner as painted: the bands of its value (resolved) and the label written on it. */
export interface CornerPainting {
  readonly bands: readonly PaintedBand[];
  readonly label: FaceLabelPainting;
}

/** Where one d4 corner's label goes: near the corner, turned so its top points at it, as large
 *  as the numbers of a plain d4. */
export interface CornerLabelSpot {
  readonly labelAt: CanvasPoint;
  readonly labelAngle: number;
  readonly labelPx: number;
}

/** The gradient of a face's bands: its line on the canvas and the offsets (0 to 1 along it)
 *  where one band ends and the next begins. */
export interface BandStops {
  readonly line: readonly [number, number, number, number];
  readonly edges: readonly number[];
}

/** The count mark of a face: its largest count (1 = no mark), or none when the face hides it.
 *
 *  Example: `countMarkOf({ label: 'S', imageAssetId: null, options: [{ symbols: [{ symbolId, count: 2 }], value: null }] }) // 2` */
export function countMarkOf(face: CustomFaceInput): number {
  if (face.hidesCount === true) return 1;
  const counts = face.options.flatMap((option) => option.symbols.map((given) => given.count));
  return Math.max(1, ...counts);
}

/** How a face of a custom die is painted, from the face and the roll's symbols: its color
 *  bands (`faceColorBandsOf`), the label, the largest count as the mark and the image.
 *
 *  Example: `customFaceSkinOf({ label: '+', imageAssetId: null, options: [{ symbols: [], value: 1 }] }, []) // { bands: [{ color: null, fraction: 1, rank: 0 }], label: '+', times: 1, imageId: null }` */
export function customFaceSkinOf(
  face: CustomFaceInput,
  symbols: readonly CustomSymbolInput[],
): CustomFaceSkin {
  return {
    bands: faceColorBandsOf(face, symbols),
    label: face.label,
    times: countMarkOf(face),
    imageId: face.imageAssetId,
  };
}

/** The outline around numbers and labels: light around the dark ink, dark around the others.
 *
 *  Example: `outlineOf('#ffffff') // 'rgba(0,0,0,0.6)'` */
export function outlineOf(numberColor: string): string {
  return numberColor.toLowerCase() === '#1a1a1a' ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.6)';
}

/** `0xrrggbb` as the canvas reads it.
 *
 *  Example: `cssHexOf(0x336699) // '#336699'` */
export function cssHexOf(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/** The skin of the face of `value` (1-based) on a die of `kind`.
 *
 *  Example: `skinOfValue(skins, 1, 'd6') // skins[0]` */
export function skinOfValue(
  skins: readonly CustomFaceSkin[],
  value: number,
  kind: DieKind,
): CustomFaceSkin {
  const skin = skins[value - 1];
  if (skin !== undefined) return skin;
  throw new RangeError(
    `Custom face of value ${value} is missing on ${kind}: expected ${value} faces or more.`,
  );
}

/** The skins of the corners of one face of a die that reads its corners (the d4), in the
 *  face's vertex order: each corner wears the face of its value.
 *
 *  Example: `cornerSkinsOf(dieShapeOf('d4'), 0, skins).length // 3` */
export function cornerSkinsOf(
  shape: DieShape,
  faceIndex: number,
  skins: readonly CustomFaceSkin[],
): CustomFaceSkin[] {
  const values = shape.vertexValues;
  if (values === null) {
    throw new RangeError(
      `Die ${shape.kind} has no corner values: expected a shape that reads its corners (the d4).`,
    );
  }
  const face = shape.faces[faceIndex];
  if (face === undefined) {
    throw new RangeError(
      `Face ${faceIndex} of ${shape.kind} is out of range: expected 0 to ${shape.faces.length - 1}.`,
    );
  }
  return face.vertices.map((vertex) => skinOfValue(skins, values[vertex] ?? 0, shape.kind));
}

function towards(from: CanvasPoint, to: CanvasPoint, share: number): CanvasPoint {
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

function centroidOf(points: readonly CanvasPoint[]): CanvasPoint {
  const sum = points.reduce((total, point) => ({ x: total.x + point.x, y: total.y + point.y }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/** The tips of a d4 face given its corners on the canvas, in corner order: the edge midpoints
 *  cut the face in four; each tip is [midpoint before, corner, midpoint after], the middle is
 *  left to the die.
 *
 *  Example: `cornerTipsOf(threeCorners)[0][1] // threeCorners[0]` */
export function cornerTipsOf(corners: readonly CanvasPoint[]): CanvasPoint[][] {
  return corners.map((corner, index) => {
    const before = corners[(index + corners.length - 1) % corners.length] ?? corner;
    const after = corners[(index + 1) % corners.length] ?? corner;
    return [towards(before, corner, 0.5), corner, towards(corner, after, 0.5)];
  });
}

/** The label spots of a d4 face given its corners on the canvas, in corner order: 0.55 of the
 *  way to the corner, 0.6 / 0.72 of the inradius tall, the top toward the corner.
 *
 *  Example: `cornerLabelSpotsOf(threeCorners)[0].labelAngle // 0 when the corner is straight up` */
export function cornerLabelSpotsOf(corners: readonly CanvasPoint[]): CornerLabelSpot[] {
  const center = centroidOf(corners);
  const edgeMidpoints = corners.map((corner, index) =>
    towards(corner, corners[(index + 1) % corners.length] ?? corner, 0.5),
  );
  const inradius = Math.min(
    ...edgeMidpoints.map((point) => Math.hypot(point.x - center.x, point.y - center.y)),
  );
  return corners.map((corner) => ({
    labelAt: towards(center, corner, CORNER_LABEL_REACH),
    labelAngle: Math.atan2(corner.x - center.x, center.y - corner.y),
    labelPx: inradius * CORNER_LABEL_PER_INRADIUS,
  }));
}

function projectionOf(point: CanvasPoint, direction: CanvasPoint): number {
  return point.x * direction.x + point.y * direction.y;
}

function areaOf(polygon: readonly CanvasPoint[]): number {
  const twice = polygon.reduce((sum, point, index) => {
    const next = polygon[(index + 1) % polygon.length] ?? point;
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  return Math.abs(twice) / 2;
}

// The part of the (convex) outline whose projection on `direction` is at most `limit`.
function clipBelow(
  outline: readonly CanvasPoint[],
  direction: CanvasPoint,
  limit: number,
): CanvasPoint[] {
  return outline.flatMap((point, index) => {
    const next = outline[(index + 1) % outline.length] ?? point;
    const [here, there] = [projectionOf(point, direction), projectionOf(next, direction)];
    const kept = here <= limit ? [point] : [];
    if (here <= limit === there <= limit) return kept;
    return [...kept, towards(point, next, (limit - here) / (there - here))];
  });
}

function edgeAt(
  outline: readonly CanvasPoint[],
  direction: CanvasPoint,
  share: number,
  range: readonly [number, number],
): number {
  const target = areaOf(outline) * share;
  let [low, high] = range;
  for (let step = 0; step < BAND_EDGE_STEPS; step += 1) {
    const middle = (low + high) / 2;
    if (areaOf(clipBelow(outline, direction, middle)) < target) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Where the bands of a face meet so each covers its fraction of the face's **area**: the
 *  gradient line runs along `direction` (unit) across the outline, and each edge is the
 *  offset on it where the area behind reaches the bands so far.
 *
 *  Example: `bandStopsOf(square, { x: 1, y: 0 }, [0.25, 0.75]).edges // [0.25]` */
export function bandStopsOf(
  outline: readonly CanvasPoint[],
  direction: CanvasPoint,
  fractions: readonly number[],
): BandStops {
  const projections = outline.map((point) => projectionOf(point, direction));
  const range = [Math.min(...projections), Math.max(...projections)] as const;
  const span = range[1] - range[0];
  const edges = fractions.slice(0, -1).map((_, index) => {
    const share = fractions.slice(0, index + 1).reduce((sum, fraction) => sum + fraction, 0);
    return (edgeAt(outline, direction, share, range) - range[0]) / span;
  });
  const [from, to] = range.map((at) => ({ x: direction.x * at, y: direction.y * at }));
  return { line: [from?.x ?? 0, from?.y ?? 0, to?.x ?? 0, to?.y ?? 0], edges };
}

// Straight bands with hard edges: each color from the edge before it to the edge after it.
function paintBands(
  context: CanvasRenderingContext2D,
  painting: FaceBandsPainting,
  direction: CanvasPoint,
  size: number,
): void {
  const { bands, outline } = painting;
  const [only] = bands;
  if (bands.length === 1 && only !== undefined) context.fillStyle = only.color;
  if (bands.length > 1) {
    const stops = bandStopsOf(
      outline,
      direction,
      bands.map((band) => band.fraction),
    );
    const gradient = context.createLinearGradient(...stops.line);
    const bounds = [0, ...stops.edges, 1];
    bands.forEach((band, index) => {
      gradient.addColorStop(bounds[index] ?? 0, band.color);
      gradient.addColorStop(bounds[index + 1] ?? 1, band.color);
    });
    context.fillStyle = gradient;
  }
  context.fillRect(0, 0, size, size);
}

function paintText(
  context: CanvasRenderingContext2D,
  text: string,
  fontPx: number,
  at: readonly [number, number],
): void {
  context.font = `700 ${fontPx}px ${DICE_FONT_FAMILY}`;
  context.lineWidth = Math.max(3, fontPx / 7);
  context.lineJoin = 'round';
  context.strokeText(text, at[0], at[1], fontPx * 1.6);
  context.fillText(text, at[0], at[1], fontPx * 1.6);
}

// Around the origin of the context: the image, the label and the count mark beside it.
function paintForeground(
  context: CanvasRenderingContext2D,
  painting: FaceLabelPainting,
  sizes: { readonly labelPx: number; readonly imagePx: number },
  image: CanvasImageSource | null,
): void {
  const { labelPx, imagePx } = sizes;
  if (image !== null) context.drawImage(image, -imagePx / 2, -imagePx / 2, imagePx, imagePx);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.strokeStyle = SKIN_TEXT_OUTLINE;
  context.fillStyle = painting.numberColor;
  if (painting.label !== '') paintText(context, painting.label, labelPx, [0, 0]);
  if (painting.times <= 1) return;
  // Beside the label (about 0.6 of its height per character) or the image, whichever is wider.
  const labelHalf = labelPx * 0.3 * painting.label.length;
  const besideX = Math.max(labelHalf, image === null ? 0 : imagePx / 2) + labelPx * 0.3;
  paintText(context, `×${painting.times}`, labelPx / 2, [besideX, labelPx * 0.5]);
}

/** Paints a whole custom face: its color bands at 135° as the label reads (each band its share
 *  of the face's area, hard edges), the image, the label and the count mark at half its size
 *  on top. Redrawn when the image arrives.
 *
 *  Example: `paintFaceSkin(canvas, { bands: [{ color: '#336699', fraction: 1 }], outline }, { label: '+', times: 1, numberColor: '#ffffff' }, null)` */
export function paintFaceSkin(
  canvas: HTMLCanvasElement,
  bands: FaceBandsPainting,
  painting: FaceLabelPainting,
  image: CanvasImageSource | null,
): void {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const size = canvas.width;
  context.clearRect(0, 0, size, size);
  context.save();
  // The face UV runs `u` toward the face's first corner (the canvas +x) and the text's right
  // along the canvas +y: a quarter turn reads it upright, and 135° as it reads (top-left to
  // bottom-right) runs toward the canvas (-1, 1).
  paintBands(context, bands, { x: -Math.SQRT1_2, y: Math.SQRT1_2 }, size);
  context.translate(size / 2, size / 2);
  context.rotate(Math.PI / 2);
  const sizes = { labelPx: Math.round(size * FACE_LABEL_SHARE), imagePx: size * FACE_IMAGE_SHARE };
  paintForeground(context, painting, sizes, image);
  context.restore();
}

function paintCornerLabel(
  context: CanvasRenderingContext2D,
  spot: CornerLabelSpot,
  painting: FaceLabelPainting,
  image: CanvasImageSource | null,
): void {
  const shown = image === null ? painting : { ...painting, label: '' };
  const sizes = { labelPx: spot.labelPx, imagePx: spot.labelPx * CORNER_IMAGE_PER_LABEL };
  context.save();
  context.translate(spot.labelAt.x, spot.labelAt.y);
  context.rotate(spot.labelAngle);
  paintForeground(context, shown, sizes, image);
  context.restore();
}

function clipTo(context: CanvasRenderingContext2D, polygon: readonly CanvasPoint[]): void {
  const [first, ...rest] = polygon;
  if (first === undefined) return;
  context.beginPath();
  context.moveTo(first.x, first.y);
  rest.forEach((point) => context.lineTo(point.x, point.y));
  context.closePath();
  context.clip();
}

// The tip is clipped a little past the face edge (filtering at the edge finds no gap) and
// never past its cut, so its bands stay out of the middle.
function paintTip(
  context: CanvasRenderingContext2D,
  tip: readonly CanvasPoint[],
  center: CanvasPoint,
  painting: CornerPainting,
  size: number,
): void {
  const [from, corner, to] = tip;
  if (from === undefined || corner === undefined || to === undefined) return;
  const outward = (point: CanvasPoint): CanvasPoint => towards(center, point, TIP_BLEED);
  context.save();
  clipTo(context, [from, outward(from), outward(corner), outward(to), to]);
  paintBands(context, { bands: painting.bands, outline: tip }, CORNER_BAND_DIRECTION, size);
  context.restore();
}

// The rim of the middle: the three cuts between the tips.
function strokeMiddle(
  context: CanvasRenderingContext2D,
  tips: readonly (readonly CanvasPoint[])[],
  size: number,
): void {
  const cuts = tips.flatMap((tip) => (tip[2] === undefined ? [] : [tip[2]]));
  const [first] = cuts;
  if (first === undefined) return;
  context.beginPath();
  context.moveTo(first.x, first.y);
  [...cuts.slice(1), first].forEach((point) => context.lineTo(point.x, point.y));
  context.lineWidth = Math.max(1.5, size * 0.01);
  context.strokeStyle = TIP_LINE_COLOR;
  context.stroke();
}

/** Paints a d4 face: the middle in the die color, each corner tip (cut at the edge midpoints)
 *  in the bands of that corner's value, banded inside the tip by area with hard edges, a thin
 *  dark rim around the middle, and each corner's label large near it, its top toward it; an
 *  image takes the place of its label.
 *
 *  Example: `paintCornerSkins(canvas, corners, [corner, corner, corner], [null, null, null], '#d9c9a3')` */
export function paintCornerSkins(
  canvas: HTMLCanvasElement,
  corners: readonly CanvasPoint[],
  paintings: readonly CornerPainting[],
  images: readonly (CanvasImageSource | null)[],
  dieColor: string,
): void {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const size = canvas.width;
  context.clearRect(0, 0, size, size);
  context.fillStyle = dieColor;
  context.fillRect(0, 0, size, size);
  const tips = cornerTipsOf(corners);
  const center = centroidOf(corners);
  tips.forEach((tip, index) => {
    const painting = paintings[index];
    if (painting !== undefined) paintTip(context, tip, center, painting, size);
  });
  strokeMiddle(context, tips, size);
  cornerLabelSpotsOf(corners).forEach((spot, index) => {
    const painting = paintings[index];
    if (painting !== undefined)
      paintCornerLabel(context, spot, painting.label, images[index] ?? null);
  });
}
