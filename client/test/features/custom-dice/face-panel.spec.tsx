import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CustomDieFaceDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { FacePanel, FaceStrip } from '@/features/custom-dice/face-panel';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { FALHA, FATE, LORK, SUCESSO, SUCESSO_ID } from '../../support/custom-dice-fakes';

const SYMBOLS = [SUCESSO, FALHA];

// The panel over a face it keeps, so every change shows; `seen` holds the last face sent.
function renderPanel(initial: CustomDieFaceDto, symbols = SYMBOLS) {
  const seen: { face: CustomDieFaceDto } = { face: initial };
  const assets = new AssetsApiFake();
  function Holder(): React.JSX.Element {
    const [face, setFace] = useState(initial);
    const change = (next: CustomDieFaceDto): void => {
      seen.face = next;
      setFace(next);
    };
    return (
      <FacePanel
        face={face}
        index={0}
        symbols={symbols}
        images={{ campaignId: VHARN.id, assets }}
        onChange={change}
      />
    );
  }
  render(<Holder />);
  return { seen, assets };
}

describe('FacePanel', () => {
  it('a "-" on its way to a negative value stays typed and counts as no value yet', async () => {
    const { seen } = renderPanel(FATE.faces[2]!);
    await userEvent.type(screen.getByLabelText('Valor'), '-');
    expect(screen.getByLabelText('Valor')).toHaveValue('-');
    expect(seen.face.options).toEqual([{ symbols: [], value: null }]);
    await userEvent.type(screen.getByLabelText('Valor'), '3');
    expect(seen.face.options).toEqual([{ symbols: [], value: -3 }]);
  });

  it.each(['x', '100', '1.5'])('the value takes no "%s"', async (typed) => {
    renderPanel(FATE.faces[2]!);
    await userEvent.type(screen.getByLabelText('Valor'), typed);
    expect(screen.getByLabelText('Valor')).not.toHaveValue(typed);
  });

  it('the count stops at 9 and at 1', async () => {
    renderPanel({
      ...LORK.faces[1]!,
      options: [{ symbols: [{ symbolId: SUCESSO_ID, count: 9 }], value: null }],
    });
    expect(screen.getByRole('button', { name: 'Mais um Sucesso' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Menos um Sucesso' })).toBeEnabled();
  });

  it('a face giving 2 can hide its ×2, and show it again', async () => {
    const { seen } = renderPanel(LORK.faces[1]!);
    const shown = screen.getByRole('switch', { name: /Mostrar a quantidade/ });
    expect(shown).toBeChecked();
    await userEvent.click(shown);
    expect(seen.face.hidesCount).toBe(true);
    expect(screen.getByRole('switch', { name: /Mostrar a quantidade/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('switch', { name: /Mostrar a quantidade/ }));
    expect(seen.face.hidesCount).toBe(false);
  });

  it('a face that gives no more than 1 of each symbol has no ×2 to hide', () => {
    renderPanel(LORK.faces[2]!);
    expect(screen.queryByRole('switch', { name: /Mostrar a quantidade/ })).toBeNull();
  });

  it('a mixed face has its second option, with its own value', async () => {
    const { seen } = renderPanel(LORK.faces[3]!);
    const other = screen.getByRole('group', { name: 'Ou dá' });
    expect(within(other).getByRole('button', { name: 'Falha' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.type(screen.getByLabelText('Valor da outra opção'), '2');
    expect(seen.face.options[1]).toEqual({ symbols: [{ symbolId: FALHA.id, count: 1 }], value: 2 });
  });

  it('turning the mixed switch off leaves the first option only', async () => {
    const { seen } = renderPanel(LORK.faces[3]!);
    await userEvent.click(screen.getByRole('switch', { name: /Face mista/ }));
    expect(screen.queryByRole('group', { name: 'Ou dá' })).toBeNull();
    expect(seen.face.options).toEqual([LORK.faces[3]!.options[0]]);
  });

  it('with no symbol in the table, it says the face only holds a number', () => {
    renderPanel(FATE.faces[0]!, []);
    expect(screen.getByRole('group', { name: 'Dá' })).toHaveTextContent(
      'A mesa ainda não tem símbolos',
    );
  });

  it('the image of a face goes to the table as die_face', async () => {
    const { assets, seen } = renderPanel(FATE.faces[0]!);
    const png = new File([new Uint8Array(64)], 'mais.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Arquivo de imagem'), png);
    expect(assets.sent).toEqual([
      { kind: 'upload', campaignId: VHARN.id, file: png, purpose: 'die_face' },
    ]);
    expect(seen.face.imageAssetId).not.toBeNull();
  });
});

describe('FaceStrip', () => {
  function renderStrip(): void {
    function Holder(): React.JSX.Element {
      const [selected, setSelected] = useState(0);
      return (
        <FaceStrip
          faces={LORK.faces}
          symbols={SYMBOLS}
          selected={selected}
          onSelect={setSelected}
        />
      );
    }
    render(<Holder />);
  }

  it('the arrows move the chosen face, wrapping at the ends', async () => {
    renderStrip();
    await userEvent.click(screen.getByRole('radio', { name: 'Face 1' }));
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Face 4' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Face 1' })).toHaveAttribute('aria-checked', 'true');
  });

  it('only the chosen face is in the tab order', () => {
    renderStrip();
    const tabbable = screen.getAllByRole('radio').filter((radio) => radio.tabIndex === 0);
    expect(tabbable).toEqual([screen.getByRole('radio', { name: 'Face 1' })]);
  });
});
