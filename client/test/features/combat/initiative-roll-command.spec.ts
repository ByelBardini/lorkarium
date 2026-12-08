import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { rollOneInitiative, sendForAnswer } from '@/features/combat/initiative-roll-command';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_GRID } from '../../support/table-session-fixtures';

const ROLL = { combatantId: 'e-kael', modifier: '5+1d6' };

describe('the initiative roll command', () => {
  let commands: TableBoardCommandsFake;
  let interaction: StoreApi<BoardInteractionStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: (failure) => `recusado: ${String(failure)}`,
    });
  });

  it('a confirmed roll answers null, once, to the table grid', async () => {
    expect(await rollOneInitiative(interaction, ROLL)).toBeNull();
    expect(commands.sentAs('rollInitiative')).toEqual([
      { name: 'rollInitiative', ...VHARN_GRID, fields: { rolls: [ROLL] } },
    ]);
  });

  it('a refused roll answers why, and the status line hears it too', async () => {
    commands.answerWith({ ok: false, failure: 'initiative_already_set' });

    expect(await rollOneInitiative(interaction, ROLL)).toBe('Essa iniciativa já foi rolada.');
    expect(interaction.getState().notice).toBe('recusado: initiative_already_set');
  });

  it('the bucket refusal carries the wait', async () => {
    commands.answerWith({ ok: false, failure: 'rate_limited', retryAfterSeconds: 3 });

    expect(await rollOneInitiative(interaction, ROLL)).toBe(
      'Muitas rolagens seguidas. Tente de novo em 3 s.',
    );
  });

  it('read only sends nothing and answers offline', async () => {
    interaction.getState().setReadOnly(true);

    const result = await sendForAnswer(interaction, (c, scope) => c.beginRounds(scope));

    expect(result).toEqual({ ok: false, failure: 'offline' });
    expect(commands.sentAs('beginRounds')).toEqual([]);
  });
});
