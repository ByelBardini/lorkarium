import { ASSET_FRAME, type FramedAssetPurposeDto } from '@lorkarium/contracts';
import { lazy, Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ImageCropRect } from '@/services/assets-api';
import type { CropAreaProps } from './crop-area';
import { CROP_CENTER, CROP_ZOOM_MIN, zoomCropByKey } from './crop-zoom';
import { CropZoomField } from './crop-zoom-field';

export type { CropAreaProps, CropImageSize } from './crop-area';
export type { CropPosition } from './crop-zoom';
export type CropAreaComponent = React.ComponentType<CropAreaProps>;

const LazyCropArea = lazy(() => import('./crop-area'));

const CROP_TITLE: Readonly<Record<FramedAssetPurposeDto, string>> = {
  campaign_photo: 'Recortar a foto da mesa',
  cover: 'Recortar a capa da mesa',
  campaign_banner: 'Recortar o banner da mesa',
};

export type ImageCropDialogProps = Readonly<{
  file: Blob;
  purpose: FramedAssetPurposeDto;
  onConfirm: (crop: ImageCropRect) => void;
  onCancel: () => void;
  /** Replaces the purpose's title (the profile banner shares the table banner's 3:1). */
  title?: string;
  /** The drag-and-zoom area; the lazy `react-easy-crop` one by default (a spec passes a fake). */
  CropArea?: CropAreaComponent;
}>;

/** Frames a chosen image in the purpose's fixed aspect before it is sent: drag, zoom by the slider
 *  or `+`/`-`, then "Enviar" hands the rectangle in percent; "Cancelar" and Esc send nothing.
 *
 *  Example: `<ImageCropDialog file={file} purpose="cover" onConfirm={send} onCancel={drop} />` */
export function ImageCropDialog(props: ImageCropDialogProps): React.JSX.Element {
  const { purpose, onConfirm, onCancel } = props;
  const Area = props.CropArea ?? LazyCropArea;
  const [zoom, setZoom] = useState(CROP_ZOOM_MIN);
  const [position, setPosition] = useState(CROP_CENTER);
  const [area, setArea] = useState<ImageCropRect | null>(null);
  const frame = ASSET_FRAME[purpose];
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-xl" onKeyDown={(event) => zoomCropByKey(event, setZoom)}>
        <DialogHeader>
          <DialogTitle>{props.title ?? CROP_TITLE[purpose]}</DialogTitle>
          <DialogDescription>
            Arraste a imagem e ajuste o zoom. A proporção fica em {frame.width}:{frame.height}.
          </DialogDescription>
        </DialogHeader>
        <Suspense fallback={<CropAreaLoading />}>
          <Area
            image={props.file}
            aspect={frame.width / frame.height}
            zoom={zoom}
            onZoomChange={setZoom}
            position={position}
            onPositionChange={setPosition}
            onAreaChange={setArea}
          />
        </Suspense>
        <CropZoomField zoom={zoom} onZoomChange={setZoom} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" disabled={area === null} onClick={() => area && onConfirm(area)}>
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CropAreaLoading(): React.JSX.Element {
  return (
    <p role="status" className="flex h-72 items-center justify-center text-muted-foreground">
      Carregando o recorte…
    </p>
  );
}
