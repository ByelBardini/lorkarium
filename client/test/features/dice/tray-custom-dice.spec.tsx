import type { CampaignRoleDto } from '@lorkarium/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DicePanel } from '@/features/dice/dice-panel';
import { VHARN } from '../../support/campaigns-api-fake';
import { vharnCatalog } from '../../support/custom-dice-fakes';
import { openVharnWithRoster } from '../../support/dice-panel-harness';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';

const TABLE = `/campaigns/${VHARN.id}/table`;

function renderTab(deps: TestDependencies, role: CampaignRoleDto) {
  const panel = (
    <DicePanel
      campaignId={VHARN.id}
      role={role}
      sessionStore={deps.sessionStore}
      openTables={deps.openTables}
      presence={null}
      services={deps}
    />
  );
  const router = createMemoryRouter(
    [
      { path: '/campaigns/:campaignId/table', element: panel },
      { path: '/campaigns/:campaignId/table/custom-dice', element: <p>Página dos dados</p> },
    ],
    { initialEntries: [TABLE] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

async function tableDice(): Promise<HTMLElement> {
  return screen.findByRole('group', { name: 'Dados da mesa' });
}

function formula(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Fórmula' });
}

describe('TrayCustomDice', () => {
  let deps: TestDependencies;

  beforeEach(() => {
    deps = testDependencies();
    deps.customDice.api.catalogs.set(VHARN.id, vharnCatalog());
    openVharnWithRoster(deps);
  });

  it('the tab loads the table’s dice: one button per die with its code', async () => {
    renderTab(deps, 'player');
    const row = await tableDice();
    expect(within(row).getByRole('button', { name: 'Adicionar Fate' })).toHaveTextContent('dF');
    expect(within(row).getByRole('button', { name: 'Adicionar Lork' })).toHaveTextContent('dL');
  });

  it('the master’s "Gerenciar dados" opens the page of the table’s dice', async () => {
    const router = renderTab(deps, 'master');
    const user = userEvent.setup();
    await user.click(within(await tableDice()).getByRole('button', { name: 'Gerenciar dados' }));
    expect(router.state.location.pathname).toBe(`${TABLE}/custom-dice`);
    expect(screen.getByText('Página dos dados')).toBeInTheDocument();
  });

  it('a player has no "Gerenciar dados"', async () => {
    renderTab(deps, 'player');
    expect(within(await tableDice()).queryByRole('button', { name: 'Gerenciar dados' })).toBeNull();
  });

  // The tiles sit in the plain dice's grid of seven, so a narrow tab never wraps a die alone.
  it('the table’s dice are laid like the plain dice: a grid of seven tiles', async () => {
    renderTab(deps, 'player');
    expect(await tableDice()).toContainElement(
      screen.getByRole('button', { name: 'Adicionar Fate' }).closest('.grid-cols-7') as HTMLElement,
    );
  });

  it('a table without dice shows no row', async () => {
    deps.customDice.api.catalogs.set(VHARN.id, vharnCatalog({ dice: [] }));
    renderTab(deps, 'master');
    await screen.findByRole('group', { name: 'Dados' });
    expect(screen.queryByRole('group', { name: 'Dados da mesa' })).toBeNull();
  });

  it('two clicks write 2dL, the corner counts 2 and "Tirar um Lork" takes one off', async () => {
    renderTab(deps, 'player');
    const user = userEvent.setup();
    const row = await tableDice();
    const lork = within(row).getByRole('button', { name: 'Adicionar Lork' });
    await user.click(lork);
    await user.click(lork);
    expect(formula()).toHaveValue('2dL');
    expect(lork).toHaveAttribute('data-in-tray', 'true');
    expect(lork).toHaveAccessibleDescription('2 na bandeja');
    expect(within(row).getByText('2', { selector: '[aria-hidden="true"]' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tirar um Lork' }));
    expect(formula()).toHaveValue('1dL');
  });

  it('a die of the table rolls like any other', async () => {
    renderTab(deps, 'player');
    const user = userEvent.setup();
    await user.click(within(await tableDice()).getByRole('button', { name: 'Adicionar Fate' }));
    await user.click(screen.getByRole('button', { name: 'Rolar' }));
    expect(deps.dice.sent[0]?.request.parts).toEqual([{ label: null, expression: '1dF' }]);
  });

  it('a code the table lacks shows its error and stops "Rolar"', async () => {
    renderTab(deps, 'player');
    await tableDice();
    const user = userEvent.setup();
    await user.type(formula(), '2dX');
    expect(screen.getByText('A mesa não tem o dado dX.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rolar' })).toBeDisabled();
  });

  it('Enter in "Fórmula" with a code the table lacks sends nothing', async () => {
    renderTab(deps, 'player');
    await tableDice();
    const user = userEvent.setup();
    await user.type(formula(), '2dX{Enter}');
    expect(deps.dice.sent).toEqual([]);
  });
});
