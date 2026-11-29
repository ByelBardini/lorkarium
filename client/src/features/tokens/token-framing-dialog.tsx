import {
  TOKEN_FRAMING_ZOOM_MAX,
  TOKEN_FRAMING_ZOOM_MIN,
  type TokenFramingDto,
} from '@lorkarium/contracts';
import { ROUND_RADIUS_SHARE } from '@lorkarium/game-core';
import { RotateCcw } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import {
  CROP_CENTER,
  CROP_ZOOM_MIN,
  type CropZoomRange,
  zoomCropByKey,
} from '@/components/image-crop/crop-zoom';
import { CropZoomField } from '@/components/image-crop/crop-zoom-field';
import type {
  CropAreaComponent,
  CropImageSize,
  CropPosition,
} from '@/components/image-crop/image-crop-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cropAreaOfFraming, framingOfCropArea } from '@/lib/token-framing';
import type { ImageCropRect } from '@/services/assets-api';
import { FRAMING_TEXT } from './token-messages';

const LazyCropArea = lazy(() => import('@/components/image-crop/crop-area'));

// The circle is the token disc, 0,84 of the cover: react-easy-crop's zoom 1 (the circle on the
// image's short side) is framing zoom 0,84, so the slider starts at its 1/0,84.
const DISC_ZOOM_SCALE = 1 / (2 * ROUND_RADIUS_SHARE);

// Down to the disc on the image's short side, below the 1× the token had before any framing.
const FRAMING_ZOOM_RANGE: CropZoomRange = {
  min: TOKEN_FRAMING_ZOOM_MIN,
  max: TOKEN_FRAMING_ZOOM_MAX,
};

export type TokenFramingDialogProps = Readonly<{
  /** The token (or form) image, by URL. */
  imageUrl: string;
  /** The framing it has now; `null` opens centered at 1×. */
  framing: TokenFramingDto | null;
  /** Whether the table connection is up: without it nothing is applied. */
  online: boolean;
  onApply: (framing: TokenFramingDto) => void;
  onCancel: () => void;
  /** The drag-and-zoom area; the lazy `react-easy-crop` one by default (a spec passes a fake). */
  CropArea?: CropAreaComponent;
}>;

type FramingCrop = Readonly<{
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  position: CropPosition;
  setPosition: (position: CropPosition) => void;
  image: CropImageSize | null;
  failed: boolean;
  attempt: number;
  setArea: (area: ImageCropRect) => void;
  loaded: (image: CropImageSize) => void;
  fail: () => void;
  retry: () => void;
  center: () => void;
  framed: () => TokenFramingDto | null;
}>;

/** Frames the token image in the circle of its round border, like an avatar editor: drag, zoom by
 *  the slider or `+`/`-`, "Centralizar" back to the center; "Aplicar borda redonda" hands the
 *  framing, "Cancelar" and Esc hand nothing. The image itself is never changed.
 *
 *  Example: `<TokenFramingDialog imageUrl={url} framing={token.framing} online onApply={save} onCancel={close} />` */
export function TokenFramingDialog(props: TokenFramingDialogProps): React.JSX.Element {
  const crop = useFramingCrop(props.framing);
  const ready = crop.image !== null;
  return (
    <Dialog open onOpenChange={(open) => !open && props.onCancel()}>
      <DialogContent
        className="sm:max-w-xl"
        onKeyDown={(event) => ready && zoomCropByKey(event, crop.setZoom, FRAMING_ZOOM_RANGE)}
      >
        <DialogHeader>
          <DialogTitle>{FRAMING_TEXT.title}</DialogTitle>
          <DialogDescription>{FRAMING_TEXT.hint}</DialogDescription>
        </DialogHeader>
        <FramingStage crop={crop} props={props} />
        <CropZoomField
          zoom={crop.zoom}
          onZoomChange={crop.setZoom}
          disabled={!ready}
          range={FRAMING_ZOOM_RANGE}
        />
        {!props.online && <p role="status">{FRAMING_TEXT.offline}</p>}
        <FramingFooter crop={crop} props={props} />
      </DialogContent>
    </Dialog>
  );
}

function useFramingCrop(framing: TokenFramingDto | null): FramingCrop {
  const [zoom, setZoom] = useState(framing?.zoom ?? CROP_ZOOM_MIN);
  const [position, setPosition] = useState(CROP_CENTER);
  const [area, setArea] = useState<ImageCropRect | null>(null);
  const [image, setImage] = useState<CropImageSize | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const startAt = (shown: CropImageSize, at: TokenFramingDto | null) => {
    setImage(shown);
    setArea(cropAreaOfFraming(at, shown));
  };
  const retry = () => {
    setFailed(false);
    setImage(null);
    setAttempt((tries) => tries + 1);
  };
  const center = () => {
    setZoom(CROP_ZOOM_MIN);
    setPosition(CROP_CENTER);
    if (image) startAt(image, null);
  };
  const framed = () => (area && image ? framingOfCropArea(area, image) : null);
  const crop = { zoom, setZoom, position, setPosition, image, failed, attempt, setArea };
  return {
    ...crop,
    loaded: (shown) => startAt(shown, framing),
    fail: () => setFailed(true),
    retry,
    center,
    framed,
  };
}

type FramingPartProps = Readonly<{ crop: FramingCrop; props: TokenFramingDialogProps }>;

function FramingStage({ crop, props }: FramingPartProps): React.JSX.Element {
  if (crop.failed) return <FramingFailed onRetry={crop.retry} />;
  const Area = props.CropArea ?? LazyCropArea;
  return (
    <div className="relative">
      <Suspense fallback={<FramingLoading />}>
        <Area
          key={crop.attempt}
          image={props.imageUrl}
          aspect={1}
          shape="round"
          zoom={crop.zoom}
          onZoomChange={crop.setZoom}
          zoomScale={DISC_ZOOM_SCALE}
          zoomRange={FRAMING_ZOOM_RANGE}
          position={crop.position}
          onPositionChange={crop.setPosition}
          initialAreaOf={(image) => cropAreaOfFraming(props.framing, image)}
          onAreaChange={crop.setArea}
          onImageLoad={crop.loaded}
          onImageFail={crop.fail}
        />
      </Suspense>
      {!crop.image && <FramingLoading overlay />}
    </div>
  );
}

function FramingLoading({ overlay }: Readonly<{ overlay?: boolean }>): React.JSX.Element {
  const place = overlay ? 'absolute inset-0 rounded-md' : 'h-72';
  return (
    <p
      role="status"
      className={`flex items-center justify-center bg-muted text-muted-foreground ${place}`}
    >
      {FRAMING_TEXT.loading}
    </p>
  );
}

function FramingFailed({ onRetry }: Readonly<{ onRetry: () => void }>): React.JSX.Element {
  return (
    <div
      role="alert"
      className="flex h-72 flex-col items-center justify-center gap-3 rounded-md bg-muted"
    >
      <p className="text-sm">{FRAMING_TEXT.failed}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {FRAMING_TEXT.retry}
      </Button>
    </div>
  );
}

function FramingFooter({ crop, props }: FramingPartProps): React.JSX.Element {
  const framed = crop.framed();
  return (
    <DialogFooter className="sm:justify-between">
      <Button type="button" variant="ghost" disabled={!crop.image} onClick={crop.center}>
        <RotateCcw aria-hidden />
        {FRAMING_TEXT.center}
      </Button>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={props.onCancel}>
          {FRAMING_TEXT.cancel}
        </Button>
        <Button
          type="button"
          disabled={!framed || !props.online}
          onClick={() => framed && props.onApply(framed)}
        >
          {FRAMING_TEXT.apply}
        </Button>
      </div>
    </DialogFooter>
  );
}
