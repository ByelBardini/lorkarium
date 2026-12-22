import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { PortalMenu } from '@/features/portals/portal-menu';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { TOWER_STAIRS_ID, towerStairs } from '../../support/portal-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_GRID, vharnBoard } from '../../support/table-session-fixtures';

describe('PortalMenu', () => {
  let commands: TableBoardCommandsFake;
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    board = createBoardStore(VHARN.id, () => undefined);
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: String,
    });
    interaction.getState().allowLayerChoice(true);
  });

  // The board has the focus; its button stands for the right click on the portal.
  function BoardWithMenu() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>tabuleiro</button>
        {open && (
          <PortalMenu
            request={{ portalId: TOWER_STAIRS_ID, x: 200, y: 200 }}
            board={board}
            interaction={interaction}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }

  async function openMenu(hidden = false): Promise<void> {
    const state = vharnBoard({ portals: [towerStairs({ hidden })] });
    board.getState().apply({ kind: 'board', state });
    render(<BoardWithMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'tabuleiro' }));
  }

  const items = () => screen.getAllByRole('menuitem').map(({ textContent }) => textContent);
  const choose = (name: string) => userEvent.click(screen.getByRole('menuitem', { name }));

  it('a pair in sight offers to hide it, to edit it and to delete it', async () => {
    await openMenu();

    expect(items()).toEqual(['Esconder dos jogadores', 'Editar portal…', 'Excluir par']);
  });

  it('"Esconder dos jogadores" hides the whole pair and closes', async () => {
    await openMenu();

    await choose('Esconder dos jogadores');

    expect(commands.sent.map(({ name, fields }) => [name, fields])).toEqual([
      ['setPortalHidden', { portalId: TOWER_STAIRS_ID, hidden: true }],
    ]);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('a hidden pair offers "Mostrar aos jogadores", which shows it', async () => {
    await openMenu(true);

    await choose('Mostrar aos jogadores');

    expect(commands.sentAs('setPortalHidden')[0]?.fields).toEqual({
      portalId: TOWER_STAIRS_ID,
      hidden: false,
    });
  });

  it('"Editar portal…" turns the portals tool on with this pair picked', async () => {
    await openMenu();

    await choose('Editar portal…');

    expect(interaction.getState()).toMatchObject({
      tool: 'portals',
      selectedPortalId: TOWER_STAIRS_ID,
    });
  });

  it('"Excluir par" deletes the pair', async () => {
    await openMenu();

    await choose('Excluir par');

    expect(commands.sentAs('deletePortal')[0]?.fields).toMatchObject({
      portalId: TOWER_STAIRS_ID,
    });
  });

  it('Esc closes it, sends nothing and gives the focus back to the board', async () => {
    await openMenu();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'tabuleiro' })).toHaveFocus());
    expect(commands.sent).toEqual([]);
  });

  it('disconnected, hiding and deleting are off', async () => {
    await openMenu();

    act(() => interaction.getState().setReadOnly(true));

    const off = (name: string) => screen.getByRole('menuitem', { name });
    expect(off('Esconder dos jogadores')).toHaveAttribute('aria-disabled', 'true');
    expect(off('Excluir par')).toHaveAttribute('aria-disabled', 'true');
  });

  it('the pair deleted by another master takes the menu with it', async () => {
    await openMenu();

    act(() => board.getState().apply({ kind: 'board', state: vharnBoard({ portals: [] }) }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
