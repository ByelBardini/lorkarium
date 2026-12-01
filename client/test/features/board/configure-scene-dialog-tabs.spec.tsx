import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SceneDto } from '@lorkarium/contracts';
import { ConfigureSceneDialog } from '@/features/board/configure-scene-dialog';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_SCENE, VHARN_GRID } from '../../support/table-session-fixtures';

const FIX_MARK = 'Tem campo para corrigir';

describe('ConfigureSceneDialog tabs', () => {
  let commands: TableBoardCommandsFake;
  let closed: number;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    closed = 0;
  });

  const assets = new AssetsApiFake();
  const dialogOn = (connected: boolean, scene: SceneDto = VHARN_SCENE): React.JSX.Element => (
    <ConfigureSceneDialog
      scope={VHARN_GRID}
      scene={scene}
      commands={commands}
      assets={assets}
      explorers={[]}
      connected={connected}
      onClose={() => {
        closed += 1;
      }}
    />
  );

  function renderDialog(scene: SceneDto = VHARN_SCENE): (connected: boolean) => void {
    const { rerender } = render(dialogOn(true, scene));
    return (connected) => rerender(dialogOn(connected, scene));
  }

  const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(name) });
  const openTab = (name: string): Promise<void> => userEvent.click(tab(name));
  const clickSave = (): Promise<void> =>
    userEvent.click(screen.getByRole('button', { name: 'Salvar cena' }));
  const opacity = () => screen.getByRole('slider', { name: 'Opacidade do grid' });

  async function replace(label: string, value: string): Promise<void> {
    const field = screen.getByLabelText(label);
    await userEvent.clear(field);
    if (value) await userEvent.type(field, value);
  }

  it('lists "Fundo e tamanho", "Grid" and "Visão", the first one selected', () => {
    renderDialog();
    const names = screen.getAllByRole('tab').map((trigger) => trigger.textContent);
    expect(names).toEqual(['Fundo e tamanho', 'Grid', 'Visão']);
    expect(tab('Fundo e tamanho')).toHaveAttribute('aria-selected', 'true');
  });

  it('every control changed across the tabs goes in one "Salvar cena", and the dialog closes', async () => {
    renderDialog();
    await replace('Largura (casas)', '25');
    await openTab('Grid');
    await userEvent.click(screen.getByRole('switch', { name: 'Movimento livre' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Grid visível' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Unidade' }));
    await userEvent.click(screen.getByRole('option', { name: 'km' }));
    opacity().focus();
    await userEvent.keyboard('{ArrowRight}');
    await openTab('Visão');
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Lembrar o que foi visto' }));
    await clickSave();

    expect(commands.sentAs('configureScene')[0]?.fields).toEqual({
      widthCells: 25,
      heightCells: 12,
      cellDistance: 1.5,
      cellUnit: 'km',
      gridVisible: false,
      gridOpacity: 31,
      backgroundAssetId: null,
      vision: 'dark',
      freeMovement: true,
      rememberExplored: false,
    });
    expect(closed).toBe(1);
  });

  it('the opacity shows its value beside the label and speaks it with the %', async () => {
    renderDialog();
    await openTab('Grid');
    opacity().focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(opacity()).toHaveAttribute('aria-valuetext', '31%');
    expect(screen.getByText('31%')).toBeInTheDocument();
  });

  it('what was typed on a tab stays when another tab is opened and closed', async () => {
    renderDialog();
    await replace('Largura (casas)', '33');
    await openTab('Visão');
    await openTab('Fundo e tamanho');

    expect(screen.getByLabelText('Largura (casas)')).toHaveValue('33');
  });

  it('saving from "Visão" with a blank width goes back to "Fundo e tamanho", focused and marked', async () => {
    renderDialog();
    await replace('Largura (casas)', '');
    await openTab('Visão');

    await clickSave();

    expect(tab('Fundo e tamanho')).toHaveAttribute('aria-selected', 'true');
    const width = screen.getByLabelText('Largura (casas)');
    expect(width).toHaveFocus();
    expect(width).toHaveAccessibleDescription('Use de 1 a 100 casas.');
    expect(within(tab('Fundo e tamanho')).getByRole('img', { name: FIX_MARK })).toBeVisible();
    expect(within(tab('Grid')).queryByRole('img', { name: FIX_MARK })).toBeNull();
    expect(commands.sent).toEqual([]);
  });

  it('a blank distance saved from "Fundo e tamanho" opens "Grid" with the distance focused', async () => {
    renderDialog();
    await openTab('Grid');
    await replace('Distância de uma casa', '');
    await openTab('Fundo e tamanho');

    await clickSave();

    expect(tab('Grid')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveFocus();
    expect(within(tab('Grid')).getByRole('img', { name: FIX_MARK })).toBeVisible();
  });

  it('errors on "Grid" and "Fundo e tamanho" saved from "Grid" focus the width, both tabs marked', async () => {
    renderDialog();
    await replace('Largura (casas)', '');
    await openTab('Grid');
    await replace('Distância de uma casa', '');

    await clickSave();

    expect(screen.getByLabelText('Largura (casas)')).toHaveFocus();
    expect(within(tab('Fundo e tamanho')).getByRole('img', { name: FIX_MARK })).toBeVisible();
    expect(within(tab('Grid')).getByRole('img', { name: FIX_MARK })).toBeVisible();
  });

  it('an error on the open tab keeps the tab', async () => {
    renderDialog();
    await openTab('Grid');
    await replace('Distância de uma casa', '');

    await clickSave();

    expect(tab('Grid')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveFocus();
  });

  it('a refusal reads in the footer and keeps the tab and what was typed', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    renderDialog();
    await openTab('Grid');
    await replace('Distância de uma casa', '3');

    await clickSave();

    expect(await screen.findByRole('alert')).toHaveTextContent('Só o mestre pode fazer isso.');
    expect(tab('Grid')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveValue('3');
    expect(closed).toBe(0);
  });

  it('a refusal and then the connection lost read only the lost connection', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    const reconnect = renderDialog();
    await clickSave();
    await screen.findByRole('alert');

    reconnect(false);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Sem conexão. Aguarde reconectar.');
  });
});
