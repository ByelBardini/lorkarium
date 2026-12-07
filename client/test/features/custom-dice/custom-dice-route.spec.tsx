import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildRoutes } from '@/app/router';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { ANA } from '../../support/auth-api-fake';
import { detailOf, QUELM, VHARN } from '../../support/campaigns-api-fake';
import { vharnCatalog } from '../../support/custom-dice-fakes';
import { vharnBoard, vharnState } from '../../support/table-session-fixtures';

const ROOM_PATH = `/campaigns/${VHARN.id}/table`;

describe('custom dice route', () => {
  let deps: TestDependencies;
  let router: ReturnType<typeof createMemoryRouter>;

  beforeEach(() => {
    deps = testDependencies();
    deps.authApi.answerMeWith(ANA);
    deps.customDice.api.catalogs.set(VHARN.id, vharnCatalog());
  });

  function renderAt(path: string): void {
    router = createMemoryRouter(buildRoutes(deps), { initialEntries: [path] });
    render(<RouterProvider router={router} />);
  }

  async function openRoom(): Promise<void> {
    deps.campaignsApi.answer('detail', { ok: true, value: detailOf(VHARN) });
    renderAt(ROOM_PATH);
    await screen.findByRole('heading', { level: 1, name: VHARN.name });
    deps.tableSessionApi.emit(
      { kind: 'state', state: vharnState() },
      { kind: 'status', status: 'live' },
      { kind: 'board', state: vharnBoard() },
    );
    await act(() => Promise.resolve());
  }

  it('the master picking "Dados da mesa" in the table menu lands on the page, with the grid', async () => {
    await openRoom();
    await userEvent.click(screen.getByRole('button', { name: 'Menu da mesa' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Dados da mesa' }));
    await screen.findByRole('heading', { level: 1, name: 'Dados da mesa' });
    expect(router.state.location.pathname).toBe(`${ROOM_PATH}/custom-dice`);
    expect(await screen.findByRole('button', { name: 'Editar Lork' })).toBeInTheDocument();
    expect(screen.getByRole('application').closest('.invisible')).not.toBeNull();
  });

  it('the page reads the list of its own table', async () => {
    await openRoom();
    await act(() => router.navigate(`${ROOM_PATH}/custom-dice`));
    await screen.findByRole('button', { name: 'Editar Fate' });
    expect(deps.customDice.api.answers.callsOf('list')).toEqual([VHARN.id]);
  });

  it('the room losing its connection holds the commands with "Reconectando…"', async () => {
    await openRoom();
    await act(() => router.navigate(`${ROOM_PATH}/custom-dice`));
    await screen.findByRole('button', { name: 'Editar Fate' });
    act(() => deps.tableSessionApi.emit({ kind: 'status', status: 'reconnecting' }));
    expect(screen.getByRole('button', { name: 'Novo dado' })).toBeDisabled();
  });

  it('a player who lands on the URL goes back to the room, with no "Dados da mesa" in the menu', async () => {
    deps.campaignsApi.answer('detail', { ok: true, value: detailOf(QUELM) });
    renderAt(`/campaigns/${QUELM.id}/table/custom-dice`);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/campaigns/${QUELM.id}/table`),
    );
    await screen.findByRole('heading', { level: 1, name: QUELM.name });
    await userEvent.click(screen.getByRole('button', { name: 'Menu da mesa' }));
    await screen.findByRole('menuitem', { name: 'Sair da mesa' });
    expect(screen.queryByRole('menuitem', { name: 'Dados da mesa' })).toBeNull();
  });
});
