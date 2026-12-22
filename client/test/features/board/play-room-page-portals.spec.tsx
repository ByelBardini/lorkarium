import { PLAN_LIMITS, type BoardStateDto, type PlanLimits } from '@lorkarium/contracts';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { buildRoutes } from '@/app/router';
import type { BoardIntent } from '@/renderer/board-renderer';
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

type RoomOptions = Readonly<{
  asPlayer?: boolean;
  limits?: PlanLimits;
  board?: Partial<BoardStateDto>;
}>;

async function openRoom(options: RoomOptions = {}): Promise<TestDependencies> {
  const { asPlayer = false, limits = PLAN_LIMITS.narrador, board = {} } = options;
  const deps = testDependencies();
  deps.authApi.answerMeWith(ANA);
  const myRole = asPlayer ? 'player' : 'master';
  deps.campaignsApi.answer('detail', {
    ok: true,
    value: detailOf({ ...VHARN, myRole, limits }),
  });
  const router = createMemoryRouter(buildRoutes(deps), {
    initialEntries: [`/campaigns/${VHARN.id}/table`],
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1 });
  const viewer = asPlayer ? { userId: BIA_AT_TABLE.userId, role: 'player' as const } : undefined;
  deps.tableSessionApi.emit(
    { kind: 'state', state: vharnState() },
    { kind: 'status', status: 'live' },
    {
      kind: 'board',
      state: vharnBoard({ portals: [towerStairs()], ...board, ...(viewer && { viewer }) }),
    },
  );
  await act(() => Promise.resolve());
  return deps;
}

function emit(deps: TestDependencies, intent: BoardIntent): void {
  act(() => deps.boardRenderers.latest().emit(intent));
}

const PICKED: BoardIntent = { kind: 'portalPicked', portalId: TOWER_STAIRS_ID };
const MENU: BoardIntent = {
  kind: 'portalMenuRequested',
  portalId: TOWER_STAIRS_ID,
  x: 200,
  y: 200,
};
const button = () => screen.queryByRole('button', { name: 'Portais (O)' });
const panel = () => screen.queryByRole('region', { name: 'Portais' });
const status = () => screen.getByRole('status', { name: 'Status do tabuleiro' });

describe('play room: the portals tool', () => {
  it('the master presses O: "Portais (O)" turns on, the panel opens and the line says how', async () => {
    await openRoom();

    await userEvent.keyboard('o');

    expect(button()).toHaveAttribute('aria-pressed', 'true');
    expect(panel()).toBeInTheDocument();
    expect(status()).toHaveTextContent('Clique onde fica o primeiro portal.');
  });

  it('two clicks on the map send one pair', async () => {
    const deps = await openRoom();
    await userEvent.keyboard('o');

    emit(deps, { kind: 'portalSpotPicked', col: 3, row: 2 });
    emit(deps, { kind: 'portalSpotPicked', col: 8, row: 6 });

    await waitFor(() => expect(deps.boardCommands.sentAs('createPortal')).toHaveLength(1));
  });

  it('Delete inside the name field edits the text and keeps the pair', async () => {
    const deps = await openRoom();
    await userEvent.keyboard('o');
    emit(deps, PICKED);

    await userEvent.click(screen.getByLabelText('Nome (opcional)'));
    await userEvent.keyboard('{Delete}{Backspace}');

    expect(deps.boardCommands.sentAs('deletePortal')).toEqual([]);
    expect(screen.getByLabelText('Nome (opcional)')).toHaveValue('Escada da torr');
  });

  it('a player has no button, no panel on O and no menu', async () => {
    const deps = await openRoom({ asPlayer: true });

    await userEvent.keyboard('o');
    emit(deps, MENU);

    expect(button()).not.toBeInTheDocument();
    expect(panel()).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('play room: the menu of a portal', () => {
  it('"Editar portal…" opens the panel on that pair', async () => {
    const deps = await openRoom();
    emit(deps, MENU);

    const menu = await screen.findByRole('menu', { name: 'Ações do portal' });
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Editar portal…' }));

    expect(await screen.findByLabelText('Nome (opcional)')).toHaveValue('Escada da torre');
  });
});

describe('play room: portals on Grátis', () => {
  const REASON = 'Portais não fazem parte do plano Grátis. O Narrador libera 5 pares por grid.';

  it('with no pair the button is off with the sentence, and O falls back to Selecionar', async () => {
    await openRoom({ limits: PLAN_LIMITS.free, board: { portals: [] } });

    await userEvent.keyboard('o');

    expect(button()).toBeDisabled();
    expect(button()).toHaveAccessibleDescription(REASON);
    expect(panel()).not.toBeInTheDocument();
    expect(status()).toHaveTextContent(REASON);
  });

  it('with pairs kept from a better plan the tool opens, and a click starts no other pair', async () => {
    const deps = await openRoom({ limits: PLAN_LIMITS.free });

    await userEvent.click(screen.getByRole('button', { name: 'Portais (O)' }));
    emit(deps, { kind: 'portalSpotPicked', col: 3, row: 2 });

    expect(panel()).toBeInTheDocument();
    expect(deps.boardRenderers.latest().lastView?.portals.ends).toHaveLength(2);
    expect(status()).toHaveTextContent(REASON);
  });
});

describe('play room: the portals on the board', () => {
  it('a player sees both ends, without the letters', async () => {
    const deps = await openRoom({ asPlayer: true });

    const ends = deps.boardRenderers.latest().lastView?.portals.ends ?? [];
    expect(ends.map(({ portalId, letter }) => [portalId, letter])).toEqual([
      [TOWER_STAIRS_ID, null],
      [TOWER_STAIRS_ID, null],
    ]);
  });

  it('a token that crossed reaches the board counted as a jump, on its new cell', async () => {
    const deps = await openRoom({ board: { tokens: [lyra()] } });

    deps.tableSessionApi.emit({
      kind: 'boardEvent',
      event: eventAt(5, {
        type: 'tokensTeleported',
        payload: { moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] },
      }),
    });

    const crossed = deps.boardRenderers.latest().lastView?.tokens.find(({ id }) => id === LYRA_ID);
    expect(crossed).toMatchObject({ teleports: 1 });
  });
});
