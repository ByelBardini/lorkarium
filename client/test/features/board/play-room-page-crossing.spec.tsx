import type { CampaignRoleDto } from '@lorkarium/contracts';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { buildRoutes } from '@/app/router';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { ANA } from '../../support/auth-api-fake';
import { VHARN, detailOf } from '../../support/campaigns-api-fake';
import { TOWER_STAIRS_ID, towerStairs } from '../../support/portal-fixtures';
import {
  BIA_AT_TABLE,
  LYRA_ID,
  eventAt,
  lyra,
  vharnBoard,
  vharnState,
} from '../../support/table-session-fixtures';

// Bia's room with Lyra beside the A of the "Escada da torre", selected and the board focused.
async function openRoom(myRole: CampaignRoleDto = 'player'): Promise<TestDependencies> {
  const deps = testDependencies();
  deps.authApi.answerMeWith({ ...ANA, id: BIA_AT_TABLE.userId, name: 'Bia', username: 'bia' });
  deps.campaignsApi.answer('detail', { ok: true, value: detailOf({ ...VHARN, myRole }) });
  const router = createMemoryRouter(buildRoutes(deps), {
    initialEntries: [`/campaigns/${VHARN.id}/table`],
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1 });
  const viewer = { userId: BIA_AT_TABLE.userId, role: myRole };
  const tokens = [lyra({ col: 4, row: 4 })];
  deps.tableSessionApi.emit(
    { kind: 'state', state: vharnState() },
    { kind: 'status', status: 'live' },
    { kind: 'board', state: vharnBoard({ viewer, tokens, portals: [towerStairs()] }) },
  );
  await act(() => Promise.resolve());
  act(() =>
    deps.boardRenderers.latest().emit({ kind: 'tokenPicked', tokenId: LYRA_ID, additive: false }),
  );
  board().focus();
  return deps;
}

const board = () => screen.getByRole('application');
const question = () => screen.queryByRole('region', { name: 'Atravessar Escada da torre?' });

// The → key, with the server's event before its ok.
async function stepOntoThePortal(deps: TestDependencies): Promise<void> {
  deps.boardCommands.hold();
  await userEvent.keyboard('{ArrowRight}');
  const moves = [{ tokenId: LYRA_ID, col: 5, row: 4 }];
  act(() =>
    deps.tableSessionApi.emit({
      kind: 'boardEvent',
      event: eventAt(5, { type: 'tokensMoved', payload: { moves } }),
    }),
  );
  await act(async () => {
    deps.boardCommands.release();
    await Promise.resolve();
  });
}

describe('play room: crossing a portal', () => {
  it('an arrow onto the portal asks, and "Atravessar" sends the crossing', async () => {
    const deps = await openRoom();

    await stepOntoThePortal(deps);
    expect(
      await screen.findByRole('region', { name: 'Atravessar Escada da torre?' }),
    ).toBeVisible();
    expect(board()).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Atravessar' }));

    expect(deps.boardCommands.sentAs('crossPortal').map(({ fields }) => fields)).toEqual([
      { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] },
    ]);
    await waitFor(() => expect(question()).not.toBeInTheDocument());
  });

  it('Esc on the board stays, with no command', async () => {
    const deps = await openRoom();
    await stepOntoThePortal(deps);
    await waitFor(() => expect(question()).toBeInTheDocument());

    await userEvent.keyboard('{Escape}');

    expect(question()).not.toBeInTheDocument();
    expect(deps.boardCommands.sentAs('crossPortal')).toEqual([]);
  });

  it('Esc with the focus on one of its buttons stays too', async () => {
    const deps = await openRoom();
    await stepOntoThePortal(deps);
    await waitFor(() => expect(question()).toBeInTheDocument());
    screen.getByRole('button', { name: 'Atravessar' }).focus();

    await userEvent.keyboard('{Escape}');

    expect(question()).not.toBeInTheDocument();
  });

  it('the connection falling keeps the question, stopped', async () => {
    const deps = await openRoom();
    await stepOntoThePortal(deps);
    await waitFor(() => expect(question()).toBeInTheDocument());

    act(() => deps.tableSessionApi.emit({ kind: 'status', status: 'reconnecting' }));

    expect(question()).toHaveTextContent('Sem conexão com a mesa. Reconectando…');
    expect(screen.getByRole('button', { name: 'Atravessar' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('the token menu has "Atravessar portal" after "Ficar"', async () => {
    const deps = await openRoom();
    await stepOntoThePortal(deps);
    await userEvent.click(await screen.findByRole('button', { name: 'Ficar' }));

    act(() =>
      deps.boardRenderers
        .latest()
        .emit({ kind: 'tokenMenuRequested', tokenId: LYRA_ID, x: 200, y: 200 }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Atravessar portal' }));

    expect(deps.boardCommands.sentAs('crossPortal')).toHaveLength(1);
  });

  it('a spectator is never asked', async () => {
    const deps = await openRoom('spectator');

    await stepOntoThePortal(deps);

    expect(question()).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Portal' })).not.toBeInTheDocument();
  });
});
