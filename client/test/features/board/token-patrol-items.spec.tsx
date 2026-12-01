import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PLAN_LIMITS, type PlanLimits, type TokenDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { boardCommandFailureMessage } from '@/features/board/board-messages';
import { TokenContextMenu } from '@/features/board/token-context-menu';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { PATROL_STARTED_AT, squarePatrol } from '../../support/patrol-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { onTablePlan } from '../../support/table-plan';
import {
  BIA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  kael,
  lyra,
  vharnBoard,
  VHARN_GRID,
} from '../../support/table-session-fixtures';

const PAUSED = squarePatrol();
const RUNNING = squarePatrol({ startedAt: PATROL_STARTED_AT });

describe('TokenContextMenu, "Patrulha ▸" (master)', () => {
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;
  let edited: string[];
  let closed: number;

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: boardCommandFailureMessage,
    });
    interaction.getState().allowLayerChoice(true);
    edited = [];
    closed = 0;
  });

  function openOn(
    tokenId: string,
    tokens: TokenDto[],
    viewer = vharnBoard().viewer,
    limits: PlanLimits = VHARN.limits,
  ): void {
    board.getState().apply({ kind: 'board', state: vharnBoard({ tokens, viewer }) });
    render(
      onTablePlan(
        limits,
        <TokenContextMenu
          request={{ tokenId, x: 120, y: 80 }}
          board={board}
          interaction={interaction}
          onApplyCondition={() => undefined}
          onChangeImage={() => undefined}
          onChangeAura={() => undefined}
          onFrameRound={() => undefined}
          onEditPatrol={(id) => edited.push(id)}
          onClose={() => (closed += 1)}
        />,
      ),
    );
  }

  const patrolling = () => screen.queryByRole('menuitemcheckbox', { name: 'Patrulhando' });
  const editRoute = () => screen.queryByRole('menuitem', { name: 'Editar rota…' });
  const openPatrolGroup = () => userEvent.click(screen.getByRole('menuitem', { name: 'Patrulha' }));

  it('"Patrulha" sits on the top level and holds "Editar rota…" and "Patrulhando"', async () => {
    openOn(KAEL_ID, [kael({ patrol: PAUSED })]);
    expect(editRoute()).toBeNull();
    expect(patrolling()).toBeNull();

    await openPatrolGroup();

    expect(editRoute()).toBeInTheDocument();
    expect(patrolling()).toHaveAttribute('aria-checked', 'false');
  });

  it('"Editar rota…" on Kael opens the editor of Kael and closes the menu', async () => {
    openOn(KAEL_ID, [kael(), lyra()]);
    await openPatrolGroup();

    await userEvent.click(screen.getByRole('menuitem', { name: 'Editar rota…' }));

    expect(edited).toEqual([KAEL_ID]);
    expect(closed).toBe(1);
  });

  it('"Patrulhando" is checked while Kael’s patrol runs', async () => {
    openOn(KAEL_ID, [kael({ patrol: RUNNING })]);
    await openPatrolGroup();

    expect(patrolling()).toHaveAttribute('aria-checked', 'true');
  });

  it('with Kael and Lyra selected, "Patrulhando" starts both in one command and says so, with no "Editar rota…"', async () => {
    interaction.getState().selectMany([KAEL_ID, LYRA_ID], { additive: false });
    openOn(KAEL_ID, [kael({ patrol: PAUSED }), lyra({ patrol: PAUSED })]);
    await openPatrolGroup();
    expect(editRoute()).toBeNull();

    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Patrulhando' }));

    expect(commands.sentAs('setTokenPatrolsActive').map(({ fields }) => fields)).toEqual([
      { tokenIds: [KAEL_ID, LYRA_ID], active: true },
    ]);
    expect(interaction.getState().notice).toBe('2 tokens patrulhando.');
  });

  it('a running patrol is paused: active false', async () => {
    openOn(KAEL_ID, [kael({ patrol: RUNNING })]);
    await openPatrolGroup();

    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Patrulhando' }));

    expect(commands.sentAs('setTokenPatrolsActive')[0]?.fields).toEqual({
      tokenIds: [KAEL_ID],
      active: false,
    });
    expect(interaction.getState().notice).toBe('Kael parado.');
  });

  it('the targets with no route are left out of the command', async () => {
    interaction.getState().selectMany([KAEL_ID, LYRA_ID], { additive: false });
    openOn(KAEL_ID, [kael({ patrol: PAUSED }), lyra()]);
    await openPatrolGroup();

    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Patrulhando' }));

    expect(commands.sentAs('setTokenPatrolsActive')[0]?.fields).toEqual({
      tokenIds: [KAEL_ID],
      active: true,
    });
  });

  it('a token with no route has "Patrulhando" off, described "Desenhe uma patrulha primeiro."', async () => {
    openOn(KAEL_ID, [kael()]);
    await openPatrolGroup();

    expect(patrolling()).toHaveAttribute('aria-disabled', 'true');
    expect(patrolling()).toHaveAccessibleDescription('Desenhe uma patrulha primeiro.');
    expect(editRoute()).not.toHaveAttribute('aria-disabled');
  });

  it('a start past 30 running patrols says "Este grid já tem 30 patrulhas ligadas."', async () => {
    commands.answerWith({ ok: false, failure: 'token_patrol_limit' });
    openOn(KAEL_ID, [kael({ patrol: PAUSED })]);
    await openPatrolGroup();

    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Patrulhando' }));

    expect(interaction.getState().notice).toBe('Este grid já tem 30 patrulhas ligadas.');
  });

  it('Bia, a player in the control of Lyra, has no "Patrulha"', () => {
    interaction.getState().allowLayerChoice(false);
    const viewer = { userId: BIA_AT_TABLE.userId, role: 'player' as const };
    openOn(LYRA_ID, [lyra({ patrol: RUNNING })], viewer);

    expect(screen.queryByRole('menuitem', { name: 'Patrulha' })).toBeNull();
    expect(patrolling()).toBeNull();
  });

  describe('on a free table (no patrol in the plan)', () => {
    it('a token with no route has "Editar rota…" and "Patrulhando" off, with "Disponível no plano Narrador"', async () => {
      openOn(KAEL_ID, [kael()], vharnBoard().viewer, PLAN_LIMITS.free);
      await openPatrolGroup();

      expect(editRoute()).toHaveAttribute('aria-disabled', 'true');
      expect(editRoute()).toHaveAccessibleDescription('Disponível no plano Narrador');
      expect(patrolling()).toHaveAttribute('aria-disabled', 'true');
      expect(patrolling()).toHaveAccessibleDescription('Disponível no plano Narrador');
    });

    it('a route kept from a paid plan cannot start, but still opens in the editor', async () => {
      openOn(KAEL_ID, [kael({ patrol: PAUSED })], vharnBoard().viewer, PLAN_LIMITS.free);
      await openPatrolGroup();

      expect(patrolling()).toHaveAttribute('aria-disabled', 'true');
      expect(editRoute()).not.toHaveAttribute('aria-disabled');
    });

    it('a patrol still running may be paused', async () => {
      openOn(KAEL_ID, [kael({ patrol: RUNNING })], vharnBoard().viewer, PLAN_LIMITS.free);
      await openPatrolGroup();

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Patrulhando' }));

      expect(commands.sentAs('setTokenPatrolsActive')[0]?.fields).toEqual({
        tokenIds: [KAEL_ID],
        active: false,
      });
    });
  });
});
