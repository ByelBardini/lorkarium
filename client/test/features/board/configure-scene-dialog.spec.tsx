import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import type { SceneDto } from '@lorkarium/contracts';
import { ConfigureSceneDialog } from '@/features/board/configure-scene-dialog';
import { AssetsApiFake, VHARN_MAP } from '../../support/assets-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_SCENE, VHARN_GRID } from '../../support/table-session-fixtures';
import { onTablePlan } from '../../support/table-plan';
import { PLAN_LIMITS } from '@lorkarium/contracts';

const openTab = (name: string): Promise<void> =>
  userEvent.click(screen.getByRole('tab', { name: new RegExp(name) }));
const clickSave = (): Promise<void> =>
  userEvent.click(screen.getByRole('button', { name: 'Salvar cena' }));

describe('ConfigureSceneDialog', () => {
  let commands: TableBoardCommandsFake;
  let assets: AssetsApiFake;
  let closed: number;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    assets = new AssetsApiFake();
    assets.answerWith({ ok: true, asset: VHARN_MAP });
    closed = 0;
  });

  function renderDialog(connected = true, scene: SceneDto = VHARN_SCENE): void {
    render(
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
      />,
    );
  }

  async function replace(label: string, value: string): Promise<void> {
    const field = screen.getByLabelText(label);
    await userEvent.clear(field);
    if (value) await userEvent.type(field, value);
  }

  it('opens on "Fundo e tamanho" with the size of the scene', () => {
    renderDialog();
    expect(screen.getByRole('dialog', { name: 'Configurar cena' })).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /Fundo e tamanho/, selected: true }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
    expect(screen.getByLabelText('Altura (casas)')).toHaveValue('12');
  });

  it('"Grid" opens with the grid of the scene', async () => {
    renderDialog();
    await openTab('Grid');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveValue('1,5');
    expect(screen.getByRole('combobox', { name: 'Unidade' })).toHaveTextContent('m');
    expect(screen.getByRole('slider', { name: 'Opacidade do grid' })).toHaveAttribute(
      'aria-valuenow',
      '30',
    );
    expect(screen.getByRole('switch', { name: 'Grid visível' })).toBeChecked();
  });

  it('saving sends scene:configure with numbers ("1,5" becomes 1.5) and closes on ok', async () => {
    renderDialog();
    await replace('Largura (casas)', '30');
    await replace('Altura (casas)', '20');
    await openTab('Grid');
    await replace('Distância de uma casa', '2,5');
    await clickSave();
    expect(commands.sent).toEqual([
      {
        name: 'configureScene',
        ...VHARN_GRID,
        fields: {
          widthCells: 30,
          heightCells: 20,
          cellDistance: 2.5,
          cellUnit: 'm',
          gridVisible: true,
          gridOpacity: 30,
          backgroundAssetId: null,
          vision: 'off',
          freeMovement: false,
          rememberExplored: true,
        },
      },
    ]);
    expect(closed).toBe(1);
  });

  const freeMovementSwitch = () => screen.getByRole('switch', { name: 'Movimento livre' });
  const saveAndSentFree = async (): Promise<unknown> => {
    await clickSave();
    return (commands.sent[0]?.fields as { freeMovement?: boolean }).freeMovement;
  };

  it('the master turns "Movimento livre" on and the command carries it', async () => {
    renderDialog();
    await openTab('Grid');
    expect(freeMovementSwitch()).not.toBeChecked();
    await userEvent.click(freeMovementSwitch());
    expect(await saveAndSentFree()).toBe(true);
  });

  it('opens with the mode of the scene, and saving untouched keeps it', async () => {
    renderDialog(true, { ...VHARN_SCENE, freeMovement: true });
    await openTab('Grid');
    expect(freeMovementSwitch()).toBeChecked();
    expect(await saveAndSentFree()).toBe(true);
  });

  it('explains what the mode does', async () => {
    renderDialog();
    await openTab('Grid');
    expect(freeMovementSwitch()).toHaveAccessibleDescription(
      'Os tokens ficam onde forem soltos, sem encaixar nas casas.',
    );
  });

  it('has no spin buttons: the numbers are text fields that keep only what makes a number', async () => {
    renderDialog();
    expect(screen.queryAllByRole('spinbutton')).toEqual([]);
    await replace('Largura (casas)', '2a5-');
    expect(screen.getByLabelText('Largura (casas)')).toHaveValue('25');
    await openTab('Grid');
    expect(screen.queryAllByRole('spinbutton')).toEqual([]);
    await replace('Distância de uma casa', '1,,5m');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveValue('1,5');
  });

  it('"Unidade" is a choice of cm, m and km, and km is sent as chosen', async () => {
    renderDialog();
    await openTab('Grid');
    await userEvent.click(screen.getByRole('combobox', { name: 'Unidade' }));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['cm', 'm', 'km']);
    await userEvent.click(screen.getByRole('option', { name: 'km' }));
    await clickSave();
    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ cellUnit: 'km' });
  });

  it('while the command is on its way it reads "Salvando…", busy and disabled', async () => {
    commands.hold();
    renderDialog();
    await clickSave();
    const saving = screen.getByRole('button', { name: 'Salvando…' });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute('aria-busy', 'true');
  });

  it('a width of 0 says "Use de 1 a 100 casas." on the field and sends nothing', async () => {
    renderDialog();
    await replace('Largura (casas)', '0');
    await clickSave();
    const width = screen.getByLabelText('Largura (casas)');
    expect(width).toHaveAttribute('aria-invalid', 'true');
    expect(width).toHaveAccessibleDescription('Use de 1 a 100 casas.');
    expect(commands.sent).toEqual([]);
  });

  it('a blank distance says how to write it', async () => {
    renderDialog();
    await openTab('Grid');
    await replace('Distância de uma casa', '');
    await clickSave();
    expect(screen.getByLabelText('Distância de uma casa')).toHaveAccessibleDescription(
      'Use uma distância maior que zero, como 1,5.',
    );
  });

  it('FORBIDDEN reads "Só o mestre pode fazer isso." in an alert and keeps the dialog', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    renderDialog();
    await clickSave();
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o mestre pode fazer isso.');
    expect(closed).toBe(0);
  });

  it('an ack that never arrives reads the offline message', async () => {
    commands.answerWith({ ok: false, failure: 'offline' });
    renderDialog();
    await clickSave();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor.');
  });

  it.each(['Fundo e tamanho', 'Grid', 'Visão'])(
    'while reconnecting, on "%s", "Salvar cena" is disabled and the footer says why',
    async (tab) => {
      renderDialog(false);
      await openTab(tab);
      expect(screen.getByRole('button', { name: 'Salvar cena' })).toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent('Sem conexão. Aguarde reconectar.');
    },
  );

  it('"Cancelar" closes without sending', async () => {
    renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(closed).toBe(1);
    expect(commands.sent).toEqual([]);
  });

  describe('background', () => {
    const MAP_SCENE: SceneDto = {
      ...VHARN_SCENE,
      widthCells: 20,
      heightCells: 10,
      background: { assetId: VHARN_MAP.id, width: 1400, height: 700 },
    };
    const proportionSwitch = () =>
      screen.getByRole('switch', { name: 'Manter proporção da imagem' });

    async function chooseMap(): Promise<void> {
      const file = new File([new Uint8Array(8)], 'mapa.webp', { type: 'image/webp' });
      await userEvent.upload(screen.getByLabelText('Arquivo de imagem'), file);
    }

    it('choosing a 1400×700 map on a 20 × 12 scene makes it 20 × 10 with the lock on', async () => {
      renderDialog();

      await chooseMap();

      expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
      expect(screen.getByLabelText('Altura (casas)')).toHaveValue('10');
      expect(proportionSwitch()).toBeChecked();
      expect(proportionSwitch()).toHaveAccessibleDescription(
        'A altura acompanha a largura pela forma da imagem.',
      );
    });

    it('saving sends the background asset with the cells it asked', async () => {
      renderDialog();
      await chooseMap();

      await clickSave();

      expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({
        widthCells: 20,
        heightCells: 10,
        backgroundAssetId: VHARN_MAP.id,
      });
    });

    it('with the lock on, a width of 30 makes the height 15', async () => {
      renderDialog(true, MAP_SCENE);

      await replace('Largura (casas)', '30');

      expect(screen.getByLabelText('Altura (casas)')).toHaveValue('15');
    });

    it('a scene without an image has no proportion to keep', () => {
      renderDialog();

      expect(
        screen.queryByRole('switch', { name: 'Manter proporção da imagem' }),
      ).not.toBeInTheDocument();
    });

    it('a stretched scene (30 × 10 on a 2:1 map) opens with the lock off', () => {
      renderDialog(true, { ...MAP_SCENE, widthCells: 30, heightCells: 10 });

      expect(proportionSwitch()).not.toBeChecked();
    });

    it('with the lock off, a height of 12 stays 12 and the width does not move (it stretches)', async () => {
      renderDialog(true, MAP_SCENE);
      await userEvent.click(proportionSwitch());

      await replace('Altura (casas)', '12');

      expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
      expect(screen.getByLabelText('Altura (casas)')).toHaveValue('12');
    });

    it('"Remover fundo" sends no background and keeps the cells', async () => {
      renderDialog(true, MAP_SCENE);

      await userEvent.click(screen.getByRole('button', { name: 'Remover fundo' }));
      await clickSave();

      expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({
        widthCells: 20,
        heightCells: 10,
        backgroundAssetId: null,
      });
    });

    it('an image that is gone from the table reads "Essa imagem não está mais na mesa."', async () => {
      commands.answerWith({ ok: false, failure: 'asset_not_found' });
      renderDialog(true, MAP_SCENE);

      await act(async () => {
        await clickSave();
      });

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Essa imagem não está mais na mesa.',
      );
    });
  });
});

describe('ConfigureSceneDialog on a grid past the plan', () => {
  const READ_ONLY =
    'Este grid passou do limite do plano Grátis (3) e está só leitura. Apague um grid mais antigo ou suba de plano.';
  const SETUP_FIELDS = [
    ['Fundo e tamanho', 'Largura (casas)'],
    ['Fundo e tamanho', 'Altura (casas)'],
    ['Grid', 'Distância de uma casa'],
    ['Grid', 'Unidade'],
    ['Grid', 'Grid visível'],
    ['Grid', 'Movimento livre'],
  ] as const;
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
  });

  function renderOn(planLocked: boolean): void {
    render(
      onTablePlan(
        PLAN_LIMITS.free,
        <ConfigureSceneDialog
          scope={VHARN_GRID}
          scene={{ ...VHARN_SCENE, planLocked }}
          commands={commands}
          assets={new AssetsApiFake()}
          explorers={[]}
          connected
          onClose={() => undefined}
        />,
      ),
    );
  }

  it.each(SETUP_FIELDS)('on "%s", "%s" is disabled on a locked grid', async (tab, label) => {
    renderOn(true);
    await openTab(tab);

    expect(screen.getByLabelText(label)).toBeDisabled();
  });

  it('the opacity slider is disabled on a locked grid', async () => {
    renderOn(true);
    await openTab('Grid');

    expect(screen.getByRole('slider', { name: 'Opacidade do grid' })).toHaveAttribute(
      'data-disabled',
    );
  });

  it.each(['Fundo e tamanho', 'Grid'])(
    '"%s" has the lock in its label and the sentence on top',
    async (tab) => {
      renderOn(true);
      const trigger = screen.getByRole('tab', { name: new RegExp(tab) });
      expect(within(trigger).getByRole('img', { name: 'Só leitura' })).toBeInTheDocument();

      await openTab(tab);

      expect(screen.getByRole('tabpanel')).toHaveTextContent(READ_ONLY);
    },
  );

  it('the background picker is disabled', () => {
    renderOn(true);

    expect(screen.getByRole('button', { name: 'Escolher imagem' })).toBeDisabled();
  });

  it('"Visão" has no lock and saving there sends the grid as it was', async () => {
    renderOn(true);
    const trigger = screen.getByRole('tab', { name: /Visão/ });
    expect(within(trigger).queryByRole('img')).not.toBeInTheDocument();

    await openTab('Visão');
    expect(screen.getByRole('tabpanel')).not.toHaveTextContent(READ_ONLY);
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    await clickSave();

    expect(commands.sent).toEqual([
      {
        name: 'configureScene',
        ...VHARN_GRID,
        fields: expect.objectContaining({ widthCells: 20, vision: 'dark' }),
      },
    ]);
  });

  it.each(SETUP_FIELDS)(
    'on "%s", "%s" is enabled on a grid within the plan',
    async (tab, label) => {
      renderOn(false);
      await openTab(tab);

      expect(screen.getByLabelText(label)).toBeEnabled();
      expect(screen.queryByRole('img', { name: 'Só leitura' })).not.toBeInTheDocument();
    },
  );
});
