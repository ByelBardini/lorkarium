export const CROP_ZOOM_MIN = 1;
export const CROP_ZOOM_MAX = 3;
export const CROP_ZOOM_STEP = 0.1;

/** The zooms a crop dialog allows. */
export type CropZoomRange = Readonly<{ min: number; max: number }>;

export const CROP_ZOOM_RANGE: CropZoomRange = { min: CROP_ZOOM_MIN, max: CROP_ZOOM_MAX };

/** Where the image sits under the frame, as react-easy-crop moves it (`{ 0, 0 }`: centered). */
export type CropPosition = Readonly<{ x: number; y: number }>;

export const CROP_CENTER: CropPosition = { x: 0, y: 0 };

// `=` is the `+` key without Shift on most layouts.
const ZOOM_KEYS: Readonly<Partial<Record<string, 'in' | 'out'>>> = {
  '+': 'in',
  '=': 'in',
  '-': 'out',
};

/** The zoom one key press away (`+` in, `-` out), kept in the range (1× to 3× by default); rounded
 *  to the step so repeated presses never drift (1.1 + 0.1 is not 1.2 in floating point).
 *
 *  Example: `steppedCropZoom(2.95, 'in') // 3` */
export function steppedCropZoom(
  zoom: number,
  direction: 'in' | 'out',
  range: CropZoomRange = CROP_ZOOM_RANGE,
): number {
  const next = zoom + (direction === 'in' ? CROP_ZOOM_STEP : -CROP_ZOOM_STEP);
  const rounded = Math.round(next / CROP_ZOOM_STEP) * CROP_ZOOM_STEP;
  return heldCropZoom(Number(rounded.toFixed(2)), range);
}

/** The zoom kept inside the range.
 *
 *  Example: `heldCropZoom(0.8, { min: 0.84, max: 3 }) // 0.84` */
export function heldCropZoom(zoom: number, range: CropZoomRange): number {
  return Math.min(range.max, Math.max(range.min, zoom));
}

/** The zoom as it is read aloud and shown next to the slider ("1,5×").
 *
 *  Example: `cropZoomText(1.5) // '1,5×'` */
export function cropZoomText(zoom: number): string {
  return `${zoom.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}×`;
}

/** Steps the zoom of a crop dialog by `+`/`=` (in) and `-` (out) pressed anywhere in it; any
 *  other key passes.
 *
 *  Example: `<DialogContent onKeyDown={(event) => zoomCropByKey(event, setZoom)}>` */
export function zoomCropByKey(
  event: Readonly<{ key: string; preventDefault: () => void }>,
  setZoom: (change: (zoom: number) => number) => void,
  range: CropZoomRange = CROP_ZOOM_RANGE,
): void {
  const direction = ZOOM_KEYS[event.key];
  if (!direction) return;
  event.preventDefault();
  setZoom((zoom) => steppedCropZoom(zoom, direction, range));
}
