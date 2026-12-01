import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SceneDto } from '@lorkarium/contracts';
import { ConfigureSceneDialog } from '@/features/board/configure-scene-dialog';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { BIA_ID } from '../../support/exploration-fixtures';
import { VHARN_SCENE, VHARN_GRID } from '../../support/table-session-fixtures';

const openTab = (name: string): Promise<void> =>
  userEvent.click(screen.getByRole('tab', { name: new RegExp(name) }));
const clickSave = (): Promise<void> =>
  userEvent.click(screen.getByRole('button', { name: 'Salvar cena' }));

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

    await openTab('Visão');
    const vision = screen.getByRole('radiogroup', { name: 'Visão dos tokens' });
    for (const name of ['Desligada', 'Escuro', 'Luz do dia']) {
      expect(within(vision).getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(within(vision).getAllByRole('radio')).toHaveLength(3);
    expect(within(vision).getByRole('radio', { name: 'Desligada' })).toBeChecked();
    await userEvent.click(within(vision).getByRole('radio', { name: 'Escuro' }));
    await clickSave();

    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ vision: 'dark' });
  });
});

describe('ConfigureSceneDialog "Lembrar o que foi visto"', () => {
  const DARK_SCENE: SceneDto = { ...VHARN_SCENE, vision: 'dark' };
  const BIA_EXPLORED = [{ userId: BIA_ID, name: 'Bia' }] as const;
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
  });

  async function renderOn(scene: SceneDto = DARK_SCENE): Promise<void> {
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
    await openTab('Visão');
  }

  const rememberSwitch = () => screen.getByRole('switch', { name: 'Lembrar o que foi visto' });
  const eraseButton = () => screen.getByRole('button', { name: 'Apagar o que foi visto…' });

  it('opens with the setting of the scene and says what it does', async () => {
    await renderOn();
    expect(rememberSwitch()).toBeChecked();
    expect(rememberSwitch()).toHaveAccessibleDescription(
      'O que cada jogador já viu fica escurecido em vez de preto.',
    );
  });

  it('turned off and saved, the command carries rememberExplored: false', async () => {
    await renderOn();
    await userEvent.click(rememberSwitch());
    await clickSave();
    expect(commands.sentAs('configureScene')[0]?.fields).toMatchObject({ rememberExplored: false });
  });

  it('a scene that does not remember opens off', async () => {
    await renderOn({ ...DARK_SCENE, rememberExplored: false });
    expect(rememberSwitch()).not.toBeChecked();
  });

  it('with the vision Desligada, the setting and the erase are disabled, with the hint', async () => {
    await renderOn(VHARN_SCENE);
    expect(rememberSwitch()).toBeDisabled();
    expect(rememberSwitch()).toHaveAccessibleDescription(
      'Ligue a visão dos tokens para lembrar o que foi visto.',
    );
    expect(eraseButton()).toBeDisabled();
  });

  it('choosing Escuro enables them while the dialog is open', async () => {
    await renderOn(VHARN_SCENE);
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    expect(rememberSwitch()).toBeEnabled();
    expect(eraseButton()).toBeEnabled();
  });

  it('the erase opens the confirmation and acts at once, without "Salvar cena"', async () => {
    await renderOn();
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
