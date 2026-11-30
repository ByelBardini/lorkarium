import { act, fireEvent, render, screen } from '@testing-library/react';
import type { CropperProps, MediaSize } from 'react-easy-crop';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CropArea from '@/components/image-crop/crop-area';
import type { CropAreaProps } from '@/components/image-crop/image-crop-dialog';
import { FakeAnimation, runAnimations } from '../../support/fake-animation';

// jsdom decodes no image, so the real react-easy-crop never measures nor reports: this fake keeps
// the props it got, so the spec plays the cropper loading and moving.
const cropper = vi.hoisted(() => ({ last: null as Partial<CropperProps> | null }));

vi.mock('react-easy-crop', async (importOriginal) => {
  const real = await importOriginal<typeof import('react-easy-crop')>();
  function FakeCropper(props: Partial<CropperProps>): React.JSX.Element {
    cropper.last = props;
    const media = props.mediaProps as React.ImgHTMLAttributes<HTMLImageElement> | undefined;
    return <img alt={media?.alt} src={props.image} onError={media?.onError} />;
  }
  return { ...real, default: FakeCropper };
});

// The token disc is 0,84 of the cover: the circle at slider 1× is react-easy-crop's 1/0,84.
const DISC_SCALE = 1 / 0.84;
// A 300×420 portrait shown 200×280 under a square circle of 200 (its short side).
const SHOWN_PORTRAIT: MediaSize = {
  width: 200,
  height: 280,
  naturalWidth: 300,
  naturalHeight: 420,
};
const CIRCLE = { width: 200, height: 200 };

function lastCropper(): Partial<CropperProps> {
  if (!cropper.last) throw new Error('react-easy-crop was never rendered');
  return cropper.last;
}

function areaProps(overrides: Partial<CropAreaProps> = {}): CropAreaProps {
  return {
    image: 'https://lork.test/assets/kael.png',
    aspect: 1,
    zoom: 1,
    onZoomChange: vi.fn<(zoom: number) => void>(),
    position: { x: 0, y: 0 },
    onPositionChange: vi.fn<(position: { x: number; y: number }) => void>(),
    onAreaChange: vi.fn<CropAreaProps['onAreaChange']>(),
    ...overrides,
  };
}

function renderArea(overrides: Partial<CropAreaProps> = {}) {
  const props = areaProps(overrides);
  render(<CropArea {...props} />);
  return props;
}

function loadShownPortrait() {
  act(() => {
    lastCropper().onCropSizeChange?.(CIRCLE);
    lastCropper().onMediaLoaded?.(SHOWN_PORTRAIT);
  });
}

describe('CropArea', () => {
  beforeEach(() => {
    cropper.last = null;
  });

  it('shows a chosen file itself under the frame, read as a data URL', async () => {
    const png = new File([new Uint8Array([137, 80, 78, 71])], 'lork.png', { type: 'image/png' });

    renderArea({ image: png, aspect: 3 });

    const image = await screen.findByRole('img', { name: 'Imagem a recortar' });
    expect(image.getAttribute('src')).toBe('data:image/png;base64,iVBORw==');
  });

  it('shows an image by URL as it is, with no reading', () => {
    renderArea();

    const image = screen.getByRole('img', { name: 'Imagem a recortar' });
    expect(image.getAttribute('src')).toBe('https://lork.test/assets/kael.png');
  });

  // Regression: measured while the dialog still scaled in, the circle came out 95% of the image
  // drawn, stopped short of its edges and saved another spot.
  it('shows the image only once the dialog around it stops scaling in', async () => {
    const dialog = document.body.appendChild(document.createElement('div'));
    const scaleIn = new FakeAnimation(dialog);
    const stopAnimations = runAnimations([scaleIn]);
    try {
      render(<CropArea {...areaProps()} />, { container: dialog });
      expect(screen.queryByRole('img', { name: 'Imagem a recortar' })).toBeNull();

      await act(() => scaleIn.finish());

      expect(screen.getByRole('img', { name: 'Imagem a recortar' })).toBeInTheDocument();
    } finally {
      stopAnimations();
    }
  });

  it('frames in a rectangle unless asked for the circle', () => {
    renderArea();
    expect(lastCropper().cropShape).toBe('rect');

    renderArea({ shape: 'round' });
    expect(lastCropper().cropShape).toBe('round');
  });

  it('hands the moved position and the framed area in percent back', () => {
    const props = renderArea();

    act(() => {
      lastCropper().onCropChange?.({ x: 4, y: -9 });
      lastCropper().onCropComplete?.(
        { x: 8, y: 20, width: 84, height: 60 },
        { x: 24, y: 84, width: 252, height: 252 },
      );
    });

    expect(props.onPositionChange).toHaveBeenCalledWith({ x: 4, y: -9 });
    expect(props.onAreaChange).toHaveBeenCalledWith({ x: 8, y: 20, width: 84, height: 60 });
  });

  it('scales the slider zoom to the cropper zoom, so 1× to 3× is the whole slider', () => {
    const props = renderArea({ zoom: 2, zoomScale: DISC_SCALE });

    expect(lastCropper().zoom).toBeCloseTo(2 / 0.84);
    expect(lastCropper().minZoom).toBeCloseTo(1 / 0.84);
    expect(lastCropper().maxZoom).toBeCloseTo(3 / 0.84);
    act(() => lastCropper().onZoomChange?.(1.5 / 0.84));
    expect(props.onZoomChange).toHaveBeenCalledWith(expect.closeTo(1.5));
  });

  it('scales the zoom range it is given like the zoom: 0.84× is the circle on the short side', () => {
    renderArea({ zoom: 1, zoomScale: DISC_SCALE, zoomRange: { min: 0.84, max: 3 } });

    expect(lastCropper().minZoom).toBeCloseTo(1);
    expect(lastCropper().maxZoom).toBeCloseTo(3 / 0.84);
  });

  it('keeps the cropper zoom as the slider zoom with no scale', () => {
    renderArea({ zoom: 2 });

    expect(lastCropper().zoom).toBe(2);
    expect(lastCropper().minZoom).toBe(1);
    expect(lastCropper().maxZoom).toBe(3);
  });

  it('tells the natural size of the image once it loads', () => {
    const onImageLoad = vi.fn<(image: { width: number; height: number }) => void>();
    renderArea({ onImageLoad });

    loadShownPortrait();

    expect(onImageLoad).toHaveBeenCalledWith({ width: 300, height: 420 });
  });

  it('starts at the initial area: the centered disc of the portrait is slider 1×, the start of the slider', () => {
    const onZoomChange = vi.fn<(zoom: number) => void>();
    const onPositionChange = vi.fn<(position: { x: number; y: number }) => void>();
    const initialAreaOf = vi.fn(() => ({ x: 8, y: 20, width: 84, height: 60 }));
    renderArea({
      shape: 'round',
      zoomScale: DISC_SCALE,
      initialAreaOf,
      onZoomChange,
      onPositionChange,
    });

    loadShownPortrait();

    expect(initialAreaOf).toHaveBeenCalledWith({ width: 300, height: 420 });
    expect(onZoomChange).toHaveBeenCalledWith(expect.closeTo(1));
    const start = onPositionChange.mock.calls[0]?.[0];
    expect(start?.x).toBeCloseTo(0);
    expect(start?.y).toBeCloseTo(0);
  });

  it('starts at an initial area up on the face, zoomed in', () => {
    const onZoomChange = vi.fn<(zoom: number) => void>();
    const onPositionChange = vi.fn<(position: { x: number; y: number }) => void>();
    // The disc of { x: 0.5, y: 0.23, zoom: 2.2 } on the 300×420 portrait.
    const face = { x: 30.909, y: 9.3636, width: 38.182, height: 27.273 };
    renderArea({
      zoomScale: DISC_SCALE,
      initialAreaOf: () => face,
      onZoomChange,
      onPositionChange,
    });

    loadShownPortrait();

    expect(onZoomChange).toHaveBeenCalledWith(expect.closeTo(2.2, 3));
    const start = onPositionChange.mock.calls[0]?.[0];
    expect(start?.x).toBeCloseTo(0, 0);
    // The face is above the center, so the image moves down under the circle.
    expect(start?.y).toBeGreaterThan(100);
  });

  it('starts where react-easy-crop starts without an initial area', () => {
    const onPositionChange = vi.fn<(position: { x: number; y: number }) => void>();
    renderArea({ onPositionChange });

    loadShownPortrait();

    expect(onPositionChange).not.toHaveBeenCalled();
  });

  it('tells when the image fails to open', () => {
    const onImageFail = vi.fn<() => void>();
    renderArea({ onImageFail });

    fireEvent.error(screen.getByRole('img', { name: 'Imagem a recortar' }));

    expect(onImageFail).toHaveBeenCalledOnce();
  });
});
