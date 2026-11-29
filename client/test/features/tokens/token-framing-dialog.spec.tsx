import type { TokenFramingDto } from '@lorkarium/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenFramingDialog } from '@/features/tokens/token-framing-dialog';
import { cropAreaOfFraming, framingOfCropArea } from '@/lib/token-framing';
import { fakeCropAreaReporting, PORTRAIT_IMAGE } from '../../support/crop-area-fake';

const KAEL_URL = 'https://lork.test/assets/kael.png';
const FACE: TokenFramingDto = { x: 0.5, y: 0.23, zoom: 2.2 };
// Where the person drags the circle in the fake: up and to the left of the portrait.
const DRAGGED_AREA = { x: 10, y: 5, width: 50, height: 35.714 };

describe('TokenFramingDialog', () => {
  let onApply: ReturnType<typeof vi.fn<(framing: TokenFramingDto) => void>>;
  let onCancel: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    onApply = vi.fn<(framing: TokenFramingDto) => void>();
    onCancel = vi.fn<() => void>();
  });

  function renderDialog(framing: TokenFramingDto | null = null, online = true) {
    render(
      <TokenFramingDialog
        imageUrl={KAEL_URL}
        framing={framing}
        online={online}
        onApply={onApply}
        onCancel={onCancel}
        CropArea={fakeCropAreaReporting(DRAGGED_AREA)}
      />,
    );
  }

  function area(): HTMLElement {
    return screen.getByLabelText('Área de recorte');
  }

  async function loadImage() {
    await userEvent.click(screen.getByRole('button', { name: 'Imagem de teste carregada' }));
  }

  function applyButton(): HTMLElement {
    return screen.getByRole('button', { name: 'Aplicar borda redonda' });
  }

  function appliedFraming(): TokenFramingDto {
    const framing = onApply.mock.calls[0]?.[0];
    if (!framing) throw new Error('"Aplicar borda redonda" handed no framing');
    return framing;
  }

  function expectFraming(actual: TokenFramingDto, expected: TokenFramingDto) {
    expect(actual.x).toBeCloseTo(expected.x);
    expect(actual.y).toBeCloseTo(expected.y);
    expect(actual.zoom).toBeCloseTo(expected.zoom);
  }

  it('frames the token image in the circle of the token disc', () => {
    renderDialog();

    expect(screen.getByRole('dialog', { name: 'Enquadrar na borda redonda' })).toBeInTheDocument();
    expect(area()).toHaveAttribute('data-image', KAEL_URL);
    expect(area()).toHaveAttribute('data-shape', 'round');
    expect(area()).toHaveAttribute('data-aspect', '1');
    expect(Number(area().dataset.zoomScale)).toBeCloseTo(1 / 0.84);
  });

  it('opens at the current framing: its zoom on the slider and its disc as the area', async () => {
    renderDialog(FACE);
    expect(screen.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '2,2×');

    await loadImage();

    const initial = JSON.parse(area().dataset.initialArea ?? 'null') as unknown;
    expect(initial).toEqual(cropAreaOfFraming(FACE, PORTRAIT_IMAGE));
  });

  it('opens centered at 1× with no framing yet', async () => {
    renderDialog(null);
    expect(screen.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '1×');

    await loadImage();

    const initial = JSON.parse(area().dataset.initialArea ?? 'null') as unknown;
    expect(initial).toEqual({
      x: expect.closeTo(8),
      y: expect.closeTo(20),
      width: expect.closeTo(84),
      height: expect.closeTo(60),
    });
  });

  it('"Aplicar borda redonda" hands the framing of the area the circle was moved to', async () => {
    renderDialog(FACE);
    await loadImage();

    await userEvent.click(screen.getByRole('button', { name: 'Recorte de teste' }));
    await userEvent.click(applyButton());

    expect(onApply).toHaveBeenCalledOnce();
    expectFraming(appliedFraming(), framingOfCropArea(DRAGGED_AREA, PORTRAIT_IMAGE));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('"Aplicar borda redonda" untouched hands the framing it opened with', async () => {
    renderDialog(FACE);
    await loadImage();

    await userEvent.click(applyButton());

    expectFraming(appliedFraming(), FACE);
  });

  it('"Centralizar" goes back to the center at 1×', async () => {
    renderDialog(FACE);
    await loadImage();
    await userEvent.click(screen.getByRole('button', { name: 'Arrastar de teste' }));
    await userEvent.click(screen.getByRole('button', { name: 'Recorte de teste' }));

    await userEvent.click(screen.getByRole('button', { name: 'Centralizar' }));
    await userEvent.click(applyButton());

    expectFraming(appliedFraming(), { x: 0.5, y: 0.5, zoom: 1 });
    expect(area()).toHaveAttribute('data-position', '0,0');
    expect(area()).toHaveAttribute('data-zoom', '1');
  });

  it('"Cancelar" gives up without applying', async () => {
    renderDialog(FACE);
    await loadImage();

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('Esc gives up without applying', async () => {
    renderDialog(FACE);

    await userEvent.keyboard('{Escape}');

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('"+" and "-" walk the zoom by 0,1', async () => {
    renderDialog(null);
    await loadImage();
    screen.getByRole('button', { name: 'Recorte de teste' }).focus();

    await userEvent.keyboard('++-+');

    expect(area()).toHaveAttribute('data-zoom', '1.2');
  });

  it('"-" from 1× goes below it, toward the disc on the short side', async () => {
    renderDialog(null);
    await loadImage();
    screen.getByRole('button', { name: 'Recorte de teste' }).focus();

    await userEvent.keyboard('-');

    expect(area()).toHaveAttribute('data-zoom', '0.9');
  });

  it.each([
    [{ x: 0.5, y: 0.5, zoom: 0.84 }, '-', '0.84'],
    [{ x: 0.5, y: 0.5, zoom: 3 }, '+', '3'],
  ])('the zoom stays between 0,84× and 3× (from %o, "%s")', async (framing, key, expected) => {
    renderDialog(framing);
    await loadImage();
    screen.getByRole('button', { name: 'Recorte de teste' }).focus();

    await userEvent.keyboard(key);

    expect(area()).toHaveAttribute('data-zoom', expected);
  });

  it('says the image is loading, with nothing to apply yet', () => {
    renderDialog(FACE);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando a imagem…');
    expect(applyButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Centralizar' })).toBeDisabled();
  });

  it('"+" does not zoom while the image is loading, like the slider', async () => {
    renderDialog(null);
    screen.getByRole('button', { name: 'Recorte de teste' }).focus();

    await userEvent.keyboard('+');

    expect(area()).toHaveAttribute('data-zoom', '1');
  });

  it('drops the loading line once the image arrives', async () => {
    renderDialog(FACE);

    await loadImage();

    expect(screen.queryByText('Carregando a imagem…')).not.toBeInTheDocument();
    expect(applyButton()).toBeEnabled();
  });

  it('says when the image does not open, and "Tentar de novo" loads it again', async () => {
    renderDialog(FACE);

    await userEvent.click(screen.getByRole('button', { name: 'Imagem de teste falhou' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Não deu para abrir a imagem do token.');
    expect(screen.queryByLabelText('Área de recorte')).not.toBeInTheDocument();
    expect(applyButton()).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando a imagem…');
    await loadImage();
    expect(applyButton()).toBeEnabled();
  });

  it('with no connection says it is reconnecting and applies nothing', async () => {
    renderDialog(FACE, false);
    await loadImage();

    expect(screen.getByRole('status')).toHaveTextContent('Sem conexão com a mesa. Reconectando…');
    expect(applyButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
  });
});
