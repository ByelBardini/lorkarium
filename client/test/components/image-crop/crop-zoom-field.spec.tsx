import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { CropZoomRange } from '@/components/image-crop/crop-zoom';
import { CropZoomField } from '@/components/image-crop/crop-zoom-field';

function ZoomHarness(
  props: Readonly<{ start: number; disabled?: boolean; range?: CropZoomRange }>,
): React.JSX.Element {
  const [zoom, setZoom] = useState(props.start);
  return (
    <CropZoomField
      zoom={zoom}
      onZoomChange={setZoom}
      disabled={props.disabled}
      range={props.range}
    />
  );
}

describe('CropZoomField', () => {
  it('is the "Zoom" slider, read aloud as "1,5×"', () => {
    render(<ZoomHarness start={1.5} />);

    const zoom = screen.getByRole('slider', { name: 'Zoom' });
    expect(zoom).toHaveAttribute('aria-valuetext', '1,5×');
    expect(zoom).toHaveAttribute('aria-valuemin', '1');
    expect(zoom).toHaveAttribute('aria-valuemax', '3');
    expect(screen.getByText('1,5×')).toBeInTheDocument();
  });

  it('walks by 0,1 with the arrows', async () => {
    render(<ZoomHarness start={1} />);
    const zoom = screen.getByRole('slider', { name: 'Zoom' });

    zoom.focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(zoom).toHaveAttribute('aria-valuetext', '1,1×');
  });

  it('with a range from 0.84, the arrows walk down to 0.84 and no further', async () => {
    render(<ZoomHarness start={1} range={{ min: 0.84, max: 3 }} />);
    const zoom = screen.getByRole('slider', { name: 'Zoom' });

    zoom.focus();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');

    expect(zoom).toHaveAttribute('aria-valuenow', '0.84');
    expect(zoom).toHaveAttribute('aria-valuetext', '0,8×');
  });

  it('with a range from 0.84, one arrow up from 0.84 lands on the step 0.9', async () => {
    render(<ZoomHarness start={0.84} range={{ min: 0.84, max: 3 }} />);
    const zoom = screen.getByRole('slider', { name: 'Zoom' });

    zoom.focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(zoom).toHaveAttribute('aria-valuenow', '0.9');
  });

  it('stays put while disabled', () => {
    render(<ZoomHarness start={1} disabled />);

    expect(screen.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('data-disabled');
  });
});
