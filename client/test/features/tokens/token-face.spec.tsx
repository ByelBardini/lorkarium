import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TokenFace } from '@/features/tokens/token-face';
import { faceStyleOf } from '@/lib/token-framing';
import { LYRA_PORTRAIT } from '../../support/assets-api-fake';

describe('TokenFace', () => {
  it('a token with an image shows it', () => {
    render(<TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round alt="Lyra" />);

    expect(screen.getByRole('img', { name: 'Lyra' })).toHaveAttribute(
      'src',
      `/api/assets/${LYRA_PORTRAIT.id}`,
    );
  });

  it('a token without an image shows its initials', () => {
    render(<TokenFace initials="LY" imageAssetId={null} round />);

    expect(screen.getByText('LY')).toBeInTheDocument();
  });

  it('an image that fails to load falls back to the initials, as on the board', () => {
    render(<TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round alt="Lyra" />);

    fireEvent.error(screen.getByRole('img', { name: 'Lyra' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('LY')).toBeInTheDocument();
  });

  it('an image that fails to load with a framing falls back to the initials too', () => {
    render(
      <TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round framing={FACE} alt="Lyra" />,
    );

    fireEvent.error(screen.getByRole('img', { name: 'Lyra' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('LY')).toBeInTheDocument();
  });
});

const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };
const PORTRAIT_SIZE = { width: 300, height: 420 };

function loadAt(image: HTMLElement, size: Readonly<{ width: number; height: number }>): void {
  Object.defineProperty(image, 'naturalWidth', { configurable: true, value: size.width });
  Object.defineProperty(image, 'naturalHeight', { configurable: true, value: size.height });
  fireEvent.load(image);
}

describe('TokenFace with a framing', () => {
  it('round, the loaded image is placed by faceStyleOf inside a round clip', () => {
    render(
      <TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round framing={FACE} alt="Lyra" />,
    );
    const image = screen.getByRole('img', { name: 'Lyra' });

    loadAt(image, PORTRAIT_SIZE);

    const style = faceStyleOf(FACE, PORTRAIT_SIZE);
    for (const side of ['left', 'top', 'width', 'height'] as const) {
      expect(image.style[side].endsWith('%')).toBe(true);
      expect(parseFloat(image.style[side])).toBeCloseTo(parseFloat(style[side]), 3);
    }
    expect(image.parentElement).toHaveClass('rounded-full', 'overflow-hidden');
  });

  it('the round clip is a block: inline, the line gap below it stretched the avatar ring into an oval', () => {
    render(
      <TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round framing={FACE} alt="Lyra" />,
    );

    const clip = screen.getByRole('img', { name: 'Lyra' }).parentElement;

    expect(clip).toHaveClass('block');
    expect(clip).not.toHaveClass('inline-block');
  });

  it('round without a framing keeps the centered cover of today', () => {
    render(
      <TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round framing={null} alt="Lyra" />,
    );
    const image = screen.getByRole('img', { name: 'Lyra' });

    loadAt(image, PORTRAIT_SIZE);

    expect(image).toHaveClass('object-cover', 'rounded-full');
    expect(image.style.left).toBe('');
  });

  it('square ignores the framing: the image keeps the cover of today', () => {
    render(
      <TokenFace
        initials="LY"
        imageAssetId={LYRA_PORTRAIT.id}
        round={false}
        framing={FACE}
        alt="Lyra"
      />,
    );
    const image = screen.getByRole('img', { name: 'Lyra' });

    loadAt(image, PORTRAIT_SIZE);

    expect(image).toHaveClass('object-cover');
    expect(image.style.left).toBe('');
  });

  it('before the image loads, it covers the face centered (no size to frame by yet)', () => {
    render(
      <TokenFace initials="LY" imageAssetId={LYRA_PORTRAIT.id} round framing={FACE} alt="Lyra" />,
    );

    expect(screen.getByRole('img', { name: 'Lyra' })).toHaveClass('object-cover');
  });
});
