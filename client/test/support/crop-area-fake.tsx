import { useState } from 'react';
import type { CropAreaProps, CropImageSize } from '@/components/image-crop/image-crop-dialog';
import type { ImageCropRect } from '@/services/assets-api';

/** A full-body portrait, taller than wide: its face is far above the center. */
export const PORTRAIT_IMAGE: CropImageSize = { width: 300, height: 420 };

/** The crop area as the spec plays it (jsdom loads no image, so `react-easy-crop` never measures):
 *  it shows what it received as `data-*` (`aspect`, `zoom`, `shape`, `zoom-scale`, the image URL,
 *  the `position` and, once loaded, the initial area it would start at). "Recorte de teste" reports
 *  `area` as if the person had stopped dragging, "Arrastar de teste" moves the position, and
 *  "Imagem de teste carregada"/"Imagem de teste falhou" play the image arriving as `image` or not.
 *
 *  Example: `<ImageCropDialog CropArea={fakeCropAreaReporting({ x: 10, y: 0, width: 80, height: 100 })} … />` */
export function fakeCropAreaReporting(
  area: ImageCropRect,
  image: CropImageSize = PORTRAIT_IMAGE,
): (props: CropAreaProps) => React.JSX.Element {
  return function FakeCropArea(props: CropAreaProps): React.JSX.Element {
    const [loaded, setLoaded] = useState(false);
    const initialArea = loaded ? props.initialAreaOf?.(image) : undefined;
    return (
      <div
        aria-label="Área de recorte"
        data-aspect={props.aspect}
        data-zoom={props.zoom}
        data-shape={props.shape ?? 'rect'}
        data-zoom-scale={props.zoomScale ?? 1}
        data-image={typeof props.image === 'string' ? props.image : 'file'}
        data-position={`${props.position.x},${props.position.y}`}
        data-initial-area={initialArea && JSON.stringify(initialArea)}
      >
        <button type="button" onClick={() => props.onAreaChange(area)}>
          Recorte de teste
        </button>
        <button type="button" onClick={() => props.onPositionChange(DRAGGED_POSITION)}>
          Arrastar de teste
        </button>
        <button
          type="button"
          onClick={() => {
            setLoaded(true);
            props.onImageLoad?.(image);
          }}
        >
          Imagem de teste carregada
        </button>
        <button type="button" onClick={() => props.onImageFail?.()}>
          Imagem de teste falhou
        </button>
      </div>
    );
  };
}

export const CENTER_STRIP: ImageCropRect = { x: 10, y: 0, width: 80, height: 100 };

const DRAGGED_POSITION = { x: 12, y: -30 };
