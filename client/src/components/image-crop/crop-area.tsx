import { useLayoutEffect, useRef, useState } from 'react';
import Cropper, {
  getInitialCropFromCroppedAreaPercentages,
  type Area,
  type MediaSize,
  type Size,
} from 'react-easy-crop';
import { whenAnimationsAroundSettle } from '@/lib/animations-around';
import { useImageDataUrl } from '@/lib/use-image-data-url';
import type { ImageCropRect } from '@/services/assets-api';
import { CROP_ZOOM_RANGE, type CropPosition, type CropZoomRange } from './crop-zoom';

/** The natural size of the image, in px. */
export type CropImageSize = Readonly<{ width: number; height: number }>;

export type CropAreaProps = Readonly<{
  /** A chosen file (shown upright: the browser applies the EXIF orientation) or an image URL. */
  image: Blob | string;
  /** `width / height` of the frame: 1, 2 or 3. */
  aspect: number;
  /** A rectangle (the default) or the circle inscribed in it. */
  shape?: 'rect' | 'round';
  /** The slider zoom, 1× to 3×. */
  zoom: number;
  onZoomChange: (zoom: number) => void;
  /** How many react-easy-crop zooms one slider zoom is (1 by default): its zoom 1 is the frame
   *  filling the image's short side, which may not be where the slider starts. */
  zoomScale?: number;
  /** The slider zooms allowed; 1× to 3× by default. */
  zoomRange?: CropZoomRange;
  position: CropPosition;
  onPositionChange: (position: CropPosition) => void;
  /** Where to start, once the image size is known: a rectangle in percent of the image. */
  initialAreaOf?: (image: CropImageSize) => ImageCropRect;
  /** The framed rectangle in percent (0..100) of the image, once the person stops moving it. */
  onAreaChange: (area: ImageCropRect) => void;
  onImageLoad?: (image: CropImageSize) => void;
  onImageFail?: () => void;
}>;

type CropFrameProps = CropAreaProps & Readonly<{ imageUrl: string | null }>;

/** Where the person drags and zooms the image under a frame of fixed aspect; the only place of
 *  `react-easy-crop`. Load it with `lazy`.
 *
 *  Example: `const CropArea = lazy(() => import('@/components/image-crop/crop-area'))` */
export default function CropArea(props: CropAreaProps): React.JSX.Element {
  if (typeof props.image === 'string') return <CropFrame {...props} imageUrl={props.image} />;
  return <FileCropFrame {...props} image={props.image} />;
}

function FileCropFrame(props: CropAreaProps & Readonly<{ image: Blob }>): React.JSX.Element {
  const imageUrl = useImageDataUrl(props.image);
  return <CropFrame {...props} imageUrl={imageUrl} />;
}

function CropFrame(props: CropFrameProps): React.JSX.Element {
  const cropSize = useRef<Size | null>(null);
  const { frame, settled } = useSettledFrame();
  const scale = props.zoomScale ?? 1;
  const range = props.zoomRange ?? CROP_ZOOM_RANGE;
  return (
    <div ref={frame} className="relative h-72 w-full overflow-hidden rounded-md bg-black">
      {props.imageUrl && settled && (
        <Cropper
          image={props.imageUrl}
          aspect={props.aspect}
          cropShape={props.shape ?? 'rect'}
          crop={props.position}
          zoom={props.zoom * scale}
          minZoom={range.min * scale}
          maxZoom={range.max * scale}
          onCropChange={props.onPositionChange}
          onZoomChange={(zoom) => props.onZoomChange(zoom / scale)}
          onCropSizeChange={(size) => {
            cropSize.current = size;
          }}
          onMediaLoaded={(media) => startCrop(props, media, cropSize.current)}
          onCropComplete={(area: Area) => props.onAreaChange(rectOf(area))}
          mediaProps={{ alt: 'Imagem a recortar', onError: props.onImageFail }}
        />
      )}
    </div>
  );
}

// react-easy-crop measures the frame on screen (getBoundingClientRect) once, when the image loads:
// inside a dialog still scaling in (zoom-in-95) the circle came out 95% of the image it drew, it
// stopped short of the edges and framed another spot. A transform fires no resize to fix it later.
function useSettledFrame(): Readonly<{
  frame: React.RefObject<HTMLDivElement | null>;
  settled: boolean;
}> {
  const frame = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => whenAnimationsAroundSettle(frame.current, () => setSettled(true)), []);
  return { frame, settled };
}

// react-easy-crop reads its own initial area before it tells the media size, so an area that
// depends on that size is applied here, by the same conversion it uses.
function startCrop(props: CropAreaProps, media: MediaSize, cropSize: Size | null): void {
  const image = { width: media.naturalWidth, height: media.naturalHeight };
  props.onImageLoad?.(image);
  const area = props.initialAreaOf?.(image);
  if (!area || !cropSize) return;
  const scale = props.zoomScale ?? 1;
  const range = props.zoomRange ?? CROP_ZOOM_RANGE;
  const start = getInitialCropFromCroppedAreaPercentages(
    area,
    media,
    0,
    cropSize,
    range.min * scale,
    range.max * scale,
  );
  props.onPositionChange(start.crop);
  props.onZoomChange(start.zoom / scale);
}

function rectOf(area: Area): ImageCropRect {
  return { x: area.x, y: area.y, width: area.width, height: area.height };
}
