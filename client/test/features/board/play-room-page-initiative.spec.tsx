import type { AuthUserDto, CampaignRoleDto, SessionMemberDto } from '@lorkarium/contracts';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildRoutes } from '@/app/router';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { ANA } from '../../support/auth-api-fake';
import { VHARN, detailOf } from '../../support/campaigns-api-fake';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  CAIO_AT_TABLE,
  LYRA_COMBATANT,
  LYRA_ID,
  duda,
  lyra,
  soloCombatant,
  vharnBoard,
  vharnCombat,
  vharnState,
} from '../../support/table-session-fixtures';

function accountOf(member: SessionMemberDto): AuthUserDto {
  const { userId: id, username, name } = member;
  return { ...ANA, id, username, name, email: `${username}@mesa.com` };
}

// Lyra is Bia's and has no initiative yet: the table is rolling.
const ROLLING_COMBAT = vharnCombat({
  rollingInitiative: true,
  currentCombatantId: null,
  combatants: [soloCombatant(LYRA_COMBATANT, LYRA_ID, null, 0)],
});

describe('play room: the "Role sua iniciativa" prompt', () => {
  let deps: TestDependencies;

  beforeEach(() => {
    deps = testDependencies();
  });

  // Opening the room is what F5 does: the prompt comes from the state, not from an event.
  async function openAs(member: SessionMemberDto, playersRollInitiative: boolean): Promise<void> {
    deps.authApi.answerMeWith(accountOf(member));
    const detail = detailOf(VHARN, { myRole: member.role, joinCode: null, playersRollInitiative });
    deps.campaignsApi.answer('detail', { ok: true, value: detail });
    const router = createMemoryRouter(buildRoutes(deps), {
      initialEntries: [`/campaigns/${VHARN.id}/table`],
    });
    render(<RouterProvider router={router} />);
    await screen.findByRole('heading', { level: 1 });
    // Lyra stays controllable even for a spectator: the room itself keeps the prompt from them.
    const tokens = [lyra()];
    const viewer = { userId: member.userId, role: member.role as CampaignRoleDto };
    deps.tableSessionApi.emit(
      { kind: 'state', state: vharnState({ members: [ANA_AT_TABLE, member, CAIO_AT_TABLE] }) },
      { kind: 'status', status: 'live' },
      { kind: 'board', state: vharnBoard({ viewer, tokens, combat: ROLLING_COMBAT }) },
    );
    await act(() => Promise.resolve());
  }

  const prompt = () => screen.queryByRole('region', { name: 'Role sua iniciativa' });

  it('Bia opening the room with Lyra blank gets the prompt over the board', async () => {
    await openAs(BIA_AT_TABLE, true);

    expect(prompt()).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Modificador de iniciativa de Lyra' }),
    ).toBeInTheDocument();
  });

  it('with the table option off Bia gets no prompt', async () => {
    await openAs(BIA_AT_TABLE, false);

    expect(prompt()).not.toBeInTheDocument();
  });

  it('a spectator never gets it', async () => {
    await openAs(duda({ role: 'spectator' }), true);

    expect(prompt()).not.toBeInTheDocument();
  });
});
