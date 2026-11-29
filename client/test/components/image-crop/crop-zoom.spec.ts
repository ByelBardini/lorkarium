import { describe, expect, it, vi } from 'vitest';
import { cropZoomText, steppedCropZoom, zoomCropByKey } from '@/components/image-crop/crop-zoom';

describe('steppedCropZoom', () => {
  it('one step in from 1.1 lands on 1.2 exactly, with no floating drift', () => {
    expect(steppedCropZoom(1.1, 'in')).toBe(1.2);
  });

  it('one step out from 1.5 lands on 1.4', () => {
    expect(steppedCropZoom(1.5, 'out')).toBe(1.4);
  });

  it('in past 3× stays at 3×', () => {
    expect(steppedCropZoom(2.95, 'in')).toBe(3);
  });

  it('out below 1× stays at 1×', () => {
    expect(steppedCropZoom(1, 'out')).toBe(1);
  });

  it('with a range from 0.84, out from 1 lands on 0.9 and the next step on 0.84', () => {
    expect(steppedCropZoom(1, 'out', { min: 0.84, max: 3 })).toBe(0.9);
    expect(steppedCropZoom(0.9, 'out', { min: 0.84, max: 3 })).toBe(0.84);
  });

  it('with a range from 0.84, in from 0.84 lands on the step 0.9', () => {
    expect(steppedCropZoom(0.84, 'in', { min: 0.84, max: 3 })).toBe(0.9);
  });
});

describe('cropZoomText', () => {
  it.each([
    [1, '1×'],
    [1.5, '1,5×'],
    [2.25, '2,3×'],
  ])('%s reads as "%s"', (zoom, text) => {
    expect(cropZoomText(zoom)).toBe(text);
  });
});

describe('zoomCropByKey', () => {
  it.each([
    ['+', 1.2],
    ['=', 1.2],
    ['-', 1],
  ])('"%s" steps the zoom from 1,1 to %s and keeps the key from typing', (key, expected) => {
    const setZoom = vi.fn<(change: (zoom: number) => number) => void>();
    const preventDefault = vi.fn<() => void>();

    zoomCropByKey({ key, preventDefault }, setZoom);

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(setZoom.mock.calls[0]?.[0](1.1)).toBe(expected);
  });

  it('leaves any other key alone', () => {
    const setZoom = vi.fn<(change: (zoom: number) => number) => void>();
    const preventDefault = vi.fn<() => void>();

    zoomCropByKey({ key: 'a', preventDefault }, setZoom);

    expect(setZoom).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
