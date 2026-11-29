import { useId } from 'react';
import { Slider } from '@/components/ui/slider';
import {
  CROP_ZOOM_RANGE,
  CROP_ZOOM_STEP,
  cropZoomText,
  heldCropZoom,
  type CropZoomRange,
} from './crop-zoom';

export type CropZoomFieldProps = Readonly<{
  zoom: number;
  onZoomChange: (zoom: number) => void;
  disabled?: boolean;
  /** The zooms allowed; 1× to 3× by default. */
  range?: CropZoomRange;
}>;

/** The "Zoom" slider of a crop dialog, 1× to 3× by 0,1 (or the range given), with the zoom
 *  written beside it.
 *
 *  Example: `<CropZoomField zoom={zoom} onZoomChange={setZoom} />` */
export function CropZoomField({
  zoom,
  onZoomChange,
  disabled,
  range = CROP_ZOOM_RANGE,
}: CropZoomFieldProps): React.JSX.Element {
  const labelId = useId();
  return (
    <div className="flex items-center gap-3">
      <span id={labelId} className="text-[13px] font-medium text-label">
        Zoom
      </span>
      <Slider
        aria-labelledby={labelId}
        aria-valuetext={cropZoomText(zoom)}
        min={trackStartOf(range)}
        max={range.max}
        step={CROP_ZOOM_STEP}
        value={[zoom]}
        disabled={disabled}
        onValueChange={([next]) => next !== undefined && onZoomChange(heldCropZoom(next, range))}
      />
      <span className="w-10 text-right text-[13px] text-muted-foreground tabular-nums">
        {cropZoomText(zoom)}
      </span>
    </div>
  );
}

// The slider snaps to min + n × step: a range starting off the step (0.84) would make 1× and 2×
// unreachable, so the track starts on the step below it and the zoom is held at the range.
function trackStartOf(range: CropZoomRange): number {
  return Number((Math.floor(range.min / CROP_ZOOM_STEP) * CROP_ZOOM_STEP).toFixed(2));
}
