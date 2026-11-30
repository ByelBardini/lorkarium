import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import type { SceneDto } from '@lorkarium/contracts';
import { ConfigureSceneDialog } from '@/features/board/configure-scene-dialog';
import { AssetsApiFake, VHARN_MAP } from '../../support/assets-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { BIA_ID } from '../../support/exploration-fixtures';
import { VHARN_SCENE, VHARN_GRID } from '../../support/table-session-fixtures';
import { onTablePlan } from '../../support/table-plan';
import { PLAN_LIMITS } from '@lorkarium/contracts';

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

  it('opens with the values of the scene', () => {
    renderDialog();
    expect(screen.getByRole('dialog', { name: 'Configurar cena' })).toBeInTheDocument();
    expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
    expect(screen.getByLabelText('Altura (casas)')).toHaveValue('12');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveValue('1,5');
    expect(screen.getByLabelText('Unidade')).toHaveValue('m');
    expect(screen.getByLabelText('Opacidade do grid (%)')).toHaveValue('30');
    expect(screen.getByRole('checkbox', { name: 'Grid visível' })).toBeChecked();
  });

  it('saving sends scene:configure with numbers ("1,5" becomes 1.5) and closes on ok', async () => {
    renderDialog();
    await replace('Largura (casas)', '30');
    await replace('Altura (casas)', '20');
    await replace('Distância de uma casa', '2,5');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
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

  const freeMovementBox = () => screen.getByRole('checkbox', { name: 'Movimento livre' });
  const saveAndSentFree = async (): Promise<unknown> => {
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    return (commands.sent[0]?.fields as { freeMovement?: boolean }).freeMovement;
  };

  it('the master turns "Movimento livre" on and the command carries it', async () => {
    renderDialog();
    expect(freeMovementBox()).not.toBeChecked();
    await userEvent.click(freeMovementBox());
    expect(await saveAndSentFree()).toBe(true);
  });

  it('opens with the mode of the scene, and saving untouched keeps it', async () => {
    renderDialog(true, { ...VHARN_SCENE, freeMovement: true });
    expect(freeMovementBox()).toBeChecked();
    expect(await saveAndSentFree()).toBe(true);
  });

  it('explains what the mode does', () => {
    renderDialog();
    expect(freeMovementBox()).toHaveAccessibleDescription(
      'Os tokens ficam onde forem soltos, sem encaixar nas casas.',
    );
  });

  it('has no spin buttons: the numbers are text fields that keep only what makes a number', async () => {
    renderDialog();
    expect(screen.queryAllByRole('spinbutton')).toEqual([]);
    await replace('Largura (casas)', '2a5-');
    expect(screen.getByLabelText('Largura (casas)')).toHaveValue('25');
    await replace('Distância de uma casa', '1,,5m');
    expect(screen.getByLabelText('Distância de uma casa')).toHaveValue('1,5');
  });

  it('"Unidade" is a choice of cm, m and km, and km is sent as chosen', async () => {
    renderDialog();
    const unit = screen.getByRole('combobox', { name: 'Unidade' });
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['cm', 'm', 'km']);
    await userEvent.selectOptions(unit, 'km');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ cellUnit: 'km' });
  });

  it('while the command is on its way it reads "Salvando…", busy and disabled', async () => {
    commands.hold();
    renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const saving = screen.getByRole('button', { name: 'Salvando…' });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute('aria-busy', 'true');
  });

  it('a width of 0 says "Use de 1 a 100 casas." on the field and sends nothing', async () => {
    renderDialog();
    await replace('Largura (casas)', '0');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const width = screen.getByLabelText('Largura (casas)');
    expect(width).toHaveAttribute('aria-invalid', 'true');
    expect(width).toHaveAccessibleDescription('Use de 1 a 100 casas.');
    expect(commands.sent).toEqual([]);
  });

  it('a blank distance says how to write it', async () => {
    renderDialog();
    await replace('Distância de uma casa', '');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByLabelText('Distância de uma casa')).toHaveAccessibleDescription(
      'Use uma distância maior que zero, como 1,5.',
    );
  });

  it('FORBIDDEN reads "Só o mestre pode fazer isso." in an alert and keeps the dialog', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o mestre pode fazer isso.');
    expect(closed).toBe(0);
  });

  it('an ack that never arrives reads the offline message', async () => {
    commands.answerWith({ ok: false, failure: 'offline' });
    renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor.');
  });

  it('while reconnecting, "Salvar" is disabled and says why', () => {
    renderDialog(false);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(screen.getByText('Sem conexão. Aguarde reconectar.')).toBeInTheDocument();
  });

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

    async function chooseMap(): Promise<void> {
      const file = new File([new Uint8Array(8)], 'mapa.webp', { type: 'image/webp' });
      await userEvent.upload(screen.getByLabelText('Arquivo de imagem'), file);
    }

    it('choosing a 1400×700 map on a 20 × 12 scene makes it 20 × 10 with the lock on', async () => {
      renderDialog();

      await chooseMap();

      expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
      expect(screen.getByLabelText('Altura (casas)')).toHaveValue('10');
      expect(screen.getByRole('checkbox', { name: 'Manter proporção da imagem' })).toBeChecked();
    });

    it('saving sends the background asset with the cells it asked', async () => {
      renderDialog();
      await chooseMap();

      await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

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

    it('a stretched scene (30 × 10 on a 2:1 map) opens with the lock off', () => {
      renderDialog(true, { ...MAP_SCENE, widthCells: 30, heightCells: 10 });

      expect(
        screen.getByRole('checkbox', { name: 'Manter proporção da imagem' }),
      ).not.toBeChecked();
    });

    it('with the lock off, a height of 12 stays 12 and the width does not move (it stretches)', async () => {
      renderDialog(true, MAP_SCENE);
      await userEvent.click(screen.getByRole('checkbox', { name: 'Manter proporção da imagem' }));

      await replace('Altura (casas)', '12');

      expect(screen.getByLabelText('Largura (casas)')).toHaveValue('20');
      expect(screen.getByLabelText('Altura (casas)')).toHaveValue('12');
    });

    it('"Remover fundo" sends no background and keeps the cells', async () => {
      renderDialog(true, MAP_SCENE);

      await userEvent.click(screen.getByRole('button', { name: 'Remover fundo' }));
      await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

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
        await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      });

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Essa imagem não está mais na mesa.',
      );
    });
  });
});

describe('ConfigureSceneDialog vision', () => {
  it('"Visão dos tokens" offers Desligada, Escuro and Luz do dia, and Escuro is sent', async () => {
    const commands = new TableBoardCommandsFake();
    render(
      <ConfigureSceneDialog
        scope={VHARN_GRID}
        scene={VHARN_SCENE}
        commands={commands}
        assets={new AssetsApiFake()}
        explorers={[]}
        connected
        onClose={() => undefined}
      />,
    );

    const vision = screen.getByRole('radiogroup', { name: 'Visão dos tokens' });
    for (const name of ['Desligada', 'Escuro', 'Luz do dia']) {
      expect(within(vision).getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(within(vision).getAllByRole('radio')).toHaveLength(3);
    expect(within(vision).getByRole('radio', { name: 'Desligada' })).toBeChecked();
    await userEvent.click(within(vision).getByRole('radio', { name: 'Escuro' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ vision: 'dark' });
  });
});

describe('ConfigureSceneDialog on a grid past the plan', () => {
  const READ_ONLY =
    'Este grid passou do limite do plano Grátis (3) e está só leitura. Apague um grid mais antigo ou suba de plano.';
  const SETUP_FIELDS = [
    'Largura (casas)',
    'Altura (casas)',
    'Distância de uma casa',
    'Unidade',
    'Opacidade do grid (%)',
    'Grid visível',
  ];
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

  it.each(SETUP_FIELDS)('"%s" is disabled on a locked grid', (label) => {
    renderOn(true);

    expect(screen.getByLabelText(label)).toBeDisabled();
  });

  it('the background picker is disabled and the sentence shows under the lock', () => {
    renderOn(true);

    expect(screen.getByRole('button', { name: 'Escolher imagem' })).toBeDisabled();
    expect(screen.getByRole('img', { name: 'Só leitura' })).toBeInTheDocument();
    expect(screen.getByText(READ_ONLY)).toBeInTheDocument();
  });

  it('vision and Movimento livre stay and saving sends the grid as it was', async () => {
    renderOn(true);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Movimento livre' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(commands.sent).toEqual([
      {
        name: 'configureScene',
        ...VHARN_GRID,
        fields: expect.objectContaining({ widthCells: 20, vision: 'dark', freeMovement: true }),
      },
    ]);
  });

  it.each(SETUP_FIELDS)('"%s" is enabled on a grid within the plan', (label) => {
    renderOn(false);

    expect(screen.getByLabelText(label)).toBeEnabled();
    expect(screen.queryByRole('img', { name: 'Só leitura' })).not.toBeInTheDocument();
  });
});

describe('ConfigureSceneDialog "Lembrar o que foi visto"', () => {
  const DARK_SCENE: SceneDto = { ...VHARN_SCENE, vision: 'dark' };
  const BIA_EXPLORED = [{ userId: BIA_ID, name: 'Bia' }] as const;
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
  });

  function renderOn(scene: SceneDto = DARK_SCENE): void {
    render(
      <ConfigureSceneDialog
        scope={VHARN_GRID}
        scene={scene}
        commands={commands}
        assets={new AssetsApiFake()}
        explorers={BIA_EXPLORED}
        connected
        onClose={() => undefined}
      />,
    );
  }

  const rememberBox = () => screen.getByRole('checkbox', { name: 'Lembrar o que foi visto' });
  const eraseButton = () => screen.getByRole('button', { name: 'Apagar o que foi visto…' });

  it('opens with the setting of the scene and says what it does', () => {
    renderOn();
    expect(rememberBox()).toBeChecked();
    expect(rememberBox()).toHaveAccessibleDescription(
      'O que cada jogador já viu fica escurecido em vez de preto.',
    );
  });

  it('turned off and saved, the command carries rememberExplored: false', async () => {
    renderOn();
    await userEvent.click(rememberBox());
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ rememberExplored: false });
  });

  it('a scene that does not remember opens unchecked', () => {
    renderOn({ ...DARK_SCENE, rememberExplored: false });
    expect(rememberBox()).not.toBeChecked();
  });

  it('with the vision Desligada, the setting and the erase are disabled, with the hint', () => {
    renderOn(VHARN_SCENE);
    expect(rememberBox()).toBeDisabled();
    expect(rememberBox()).toHaveAccessibleDescription(
      'Ligue a visão dos tokens para lembrar o que foi visto.',
    );
    expect(eraseButton()).toBeDisabled();
  });

  it('choosing Escuro enables them while the dialog is open', async () => {
    renderOn(VHARN_SCENE);
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    expect(rememberBox()).toBeEnabled();
    expect(eraseButton()).toBeEnabled();
  });

  it('the erase opens the confirmation and acts at once, without "Salvar"', async () => {
    renderOn();
    await userEvent.click(eraseButton());
    expect(
      screen.getByRole('alertdialog', { name: 'Apagar o que foi visto?' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar' }));

    expect(commands.sent).toEqual([
      { name: 'resetExplored', ...VHARN_GRID, fields: { userId: null } },
    ]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Configurar cena' })).toBeInTheDocument();
  });
});
