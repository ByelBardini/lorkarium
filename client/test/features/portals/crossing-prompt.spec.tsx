import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { CrossingPrompt } from '@/features/portals/crossing-prompt';
import { createRoomLayoutStore, type RoomLayoutStore } from '@/stores/room-layout-store';
import { TOWER_STAIRS_ID, towerStairs } from '../../support/portal-fixtures';
import { BRAM_ID, PortalTable, bram } from '../../support/portal-table';
import { StorageFake } from '../../support/storage-fake';
import { KAEL_ID, LYRA_ID, kael, lyra } from '../../support/table-session-fixtures';
import { emulateViewport } from '../../support/viewport';

describe('CrossingPrompt', () => {
  emulateViewport('desktop');
  let table: PortalTable;
  let roomLayout: StoreApi<RoomLayoutStore>;

  beforeEach(() => {
    table = new PortalTable();
    roomLayout = createRoomLayoutStore(new StorageFake());
  });

  function open(): ReturnType<typeof render> {
    return render(
      <>
        <button type="button">Tabuleiro</button>
        <CrossingPrompt
          board={table.board}
          interaction={table.interaction}
          roomLayout={roomLayout}
        />
      </>,
    );
  }

  const walkLyra = () => act(() => table.walk(LYRA_ID, 5, 4));
  const bar = (name = 'Atravessar Escada da torre?') => screen.queryByRole('region', { name });
  const cross = () => screen.getByRole('button', { name: /^Atravess/ });
  const stay = () => screen.getByRole('button', { name: 'Ficar' });
  const announced = () => screen.getByRole('status', { name: 'Portal' });

  it('nothing shows until the viewer stops a token on a portal', async () => {
    open();
    expect(bar()).not.toBeInTheDocument();

    await walkLyra();

    expect(bar()).toBeInTheDocument();
  });

  it('a pair with no name is "o portal"', async () => {
    table.show({ portals: [towerStairs({ name: null })] });
    open();

    await walkLyra();

    expect(bar('Atravessar o portal?')).toBeInTheDocument();
  });

  it('one token has no line under the question', async () => {
    open();

    await walkLyra();

    expect(bar()).toHaveTextContent(/^Atravessar Escada da torre\?FicarAtravessar$/);
  });

  it('three tokens are named under the question', async () => {
    const portal = towerStairs({ a: { ...towerStairs().a, height: 2 } });
    const names = [
      lyra({ col: 4, row: 4 }),
      kael({ col: 4, row: 3, name: 'Lobo cinzento' }),
      bram(),
    ];
    table.show({ portals: [portal], tokens: names });
    open();

    await act(() =>
      table.walkTogether([
        { tokenId: LYRA_ID, col: 5, row: 4 },
        { tokenId: KAEL_ID, col: 6, row: 4 },
        { tokenId: BRAM_ID, col: 5, row: 5 },
      ]),
    );

    expect(bar()).toHaveTextContent('Vão 3 tokens: Lyra, Lobo cinzento e Bram.');
  });

  it('a crowd names the first five and counts the rest', async () => {
    const crowd = ['Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fábio', 'Gil'].map((name, index) =>
      lyra({ id: `aa11bb22-cc33-4d44-8e55-ff667788990${index}`, name, col: 4, row: 4 }),
    );
    table.show({ tokens: crowd });
    open();

    await act(() => table.walkTogether(crowd.map(({ id }) => ({ tokenId: id, col: 5, row: 4 }))));

    expect(bar()).toHaveTextContent('Vão 7 tokens: Ana, Bia, Caio, Duda, Edu e mais 2.');
  });

  it('"Atravessar" sends the pair and the token, says it is on its way and goes on the ok', async () => {
    open();
    await walkLyra();
    table.commands.hold();

    await userEvent.dblClick(cross());

    expect(cross()).toHaveTextContent('Atravessando…');
    expect(cross()).toHaveAttribute('aria-disabled', 'true');
    expect(stay()).toHaveAttribute('aria-disabled', 'true');
    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
    act(() => table.commands.release());
    await waitFor(() => expect(bar()).not.toBeInTheDocument());
  });

  it('"Ficar" takes it away with no command', async () => {
    open();
    await walkLyra();

    await userEvent.click(stay());

    expect(bar()).not.toBeInTheDocument();
    expect(table.crossings()).toEqual([]);
  });

  it('with no free cell at the exit it says so and lets the person try again', async () => {
    open();
    await walkLyra();
    table.commands.answerWith({ ok: false, failure: 'no_free_cells' });

    await userEvent.click(cross());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não há casa livre na saída. Espere alguém sair e tente de novo.',
    );
    await userEvent.click(cross());
    expect(table.crossings()).toHaveLength(2);
  });

  it('offline it says so and both buttons stop, until the connection is back', async () => {
    open();
    await walkLyra();

    act(() => table.interaction.getState().setReadOnly(true));
    expect(bar()).toHaveTextContent('Sem conexão com a mesa. Reconectando…');
    expect(cross()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(stay());
    expect(bar()).toBeInTheDocument();

    act(() => table.interaction.getState().setReadOnly(false));
    expect(cross()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(cross());
    expect(table.crossings()).toHaveLength(1);
  });

  it('it is announced politely and leaves the focus where it was', async () => {
    open();
    const boardButton = screen.getByRole('button', { name: 'Tabuleiro' });
    boardButton.focus();
    expect(announced()).toBeEmptyDOMElement();

    await walkLyra();

    expect(announced()).toHaveTextContent('Atravessar Escada da torre?');
    expect(boardButton).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Tab reaches both buttons, and answering gives the focus back', async () => {
    open();
    const boardButton = screen.getByRole('button', { name: 'Tabuleiro' });
    boardButton.focus();
    await walkLyra();

    await userEvent.tab();
    expect(stay()).toHaveFocus();
    await userEvent.tab();
    expect(cross()).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(bar()).not.toBeInTheDocument());
    expect(table.crossings()).toHaveLength(1);
    expect(boardButton).toHaveFocus();
  });

  it('a refusal keeps the focus on "Atravessar", to try again from the keyboard', async () => {
    open();
    await walkLyra();
    table.commands.answerWith({ ok: false, failure: 'no_free_cells' });
    cross().focus();

    await userEvent.keyboard('{Enter}');

    await screen.findByRole('alert');
    expect(cross()).toHaveFocus();
  });

  it('it sits over the chat bar, and at the top when the chat is open', async () => {
    open();
    await walkLyra();
    const place = () => bar()?.parentElement?.className ?? '';
    expect(place()).toContain('bottom-16');

    act(() => roomLayout.getState().openChat());

    expect(place()).toContain('top-14');
    expect(place()).not.toContain('bottom-16');
  });

  it('leaving the grid takes the question away', async () => {
    const { unmount } = open();
    await walkLyra();

    unmount();

    expect(table.interaction.getState().portalQuestion).toBeNull();
  });
});
