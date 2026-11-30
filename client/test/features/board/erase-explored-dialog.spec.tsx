import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { EraseExploredDialog } from '@/features/board/erase-explored-dialog';
import type { ExplorerOption } from '@/features/board/explorer-options';
import { BIA_ID, CAIO_ID } from '../../support/exploration-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_GRID } from '../../support/table-session-fixtures';

const BIA_AND_CAIO: readonly ExplorerOption[] = [
  { userId: BIA_ID, name: 'Bia' },
  { userId: CAIO_ID, name: 'Caio' },
];

describe('EraseExploredDialog', () => {
  let commands: TableBoardCommandsFake;
  let closed: number;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    closed = 0;
  });

  function renderDialog(explorers = BIA_AND_CAIO, connected = true): void {
    render(
      <EraseExploredDialog
        scope={VHARN_GRID}
        explorers={explorers}
        commands={commands}
        connected={connected}
        onClose={() => {
          closed += 1;
        }}
      />,
    );
  }

  const eraseButton = () => screen.getByRole('button', { name: 'Apagar' });

  it('asks before erasing and says it cannot be undone', () => {
    renderDialog();
    expect(
      screen.getByRole('alertdialog', { name: 'Apagar o que foi visto?' }),
    ).toHaveAccessibleDescription('O que foi explorado volta para o preto. Não dá para desfazer.');
  });

  it('"Todos os jogadores" is the default and "Apagar" erases everyone\'s memory, then closes', async () => {
    renderDialog();
    expect(screen.getByRole('combobox', { name: 'De quem' })).toHaveTextContent(
      'Todos os jogadores',
    );

    await userEvent.click(eraseButton());

    expect(commands.sentAs('resetExplored')).toEqual([
      { name: 'resetExplored', ...VHARN_GRID, fields: { userId: null } },
    ]);
    expect(closed).toBe(1);
  });

  it('"De quem" offers everyone, then each player who explored the grid', async () => {
    renderDialog();
    await userEvent.click(screen.getByRole('combobox', { name: 'De quem' }));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Todos os jogadores', 'Bia', 'Caio']);
  });

  it('choosing Bia erases only her memory', async () => {
    renderDialog();
    await userEvent.click(screen.getByRole('combobox', { name: 'De quem' }));
    await userEvent.click(screen.getByRole('option', { name: 'Bia' }));

    await userEvent.click(eraseButton());

    expect(commands.sentAs('resetExplored')[0]?.fields).toEqual({ userId: BIA_ID });
  });

  it('while the command is on its way it reads "Apagando…", busy and disabled', async () => {
    commands.hold();
    renderDialog();

    await userEvent.click(eraseButton());

    const erasing = screen.getByRole('button', { name: 'Apagando…' });
    expect(erasing).toBeDisabled();
    expect(erasing).toHaveAttribute('aria-busy', 'true');
    expect(closed).toBe(0);
  });

  it('a refusal shows why in an alert and keeps the dialog open', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    renderDialog();

    await userEvent.click(eraseButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Só o mestre pode apagar o que foi visto.',
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(closed).toBe(0);
  });

  it('a scene that does not remember reads why', async () => {
    commands.answerWith({ ok: false, failure: 'exploration_off' });
    renderDialog();

    await userEvent.click(eraseButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esta cena não lembra o que foi visto.',
    );
  });

  it('with nobody explored, it says so and offers only "Fechar"', async () => {
    renderDialog([]);

    expect(screen.getByText('Ninguém explorou este grid ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'De quem' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apagar' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(closed).toBe(1);
    expect(commands.sent).toEqual([]);
  });

  it('while reconnecting, "Apagar" is disabled and says why (there is no queue)', () => {
    renderDialog(BIA_AND_CAIO, false);

    expect(eraseButton()).toBeDisabled();
    expect(screen.getByText('Sem conexão com a mesa. Reconectando…')).toBeInTheDocument();
  });

  it('"Cancelar" closes without sending', async () => {
    renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(closed).toBe(1);
    expect(commands.sent).toEqual([]);
  });
});
