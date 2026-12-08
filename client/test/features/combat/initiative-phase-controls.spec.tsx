import type { CombatantDto, CombatDto, TokenDto } from '@lorkarium/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { CombatHeader } from '@/features/combat/combat-header';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { ANA } from '../../support/auth-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  lyra,
  soloCombatant,
  vharnBoard,
  vharnCombat,
  VHARN_GRID,
} from '../../support/table-session-fixtures';

const KAEL = lyra({ id: 'kael-token', name: 'Kael', controllerIds: [BIA_AT_TABLE.userId] });
const ORC = lyra({ id: 'orc-token', name: 'Orc', controllerIds: [ANA.id] });
const BANDIT_A = lyra({ id: 'bandit-a', name: 'Bandido 1', controllerIds: [] });
const BANDIT_B = lyra({ id: 'bandit-b', name: 'Bandido 2', controllerIds: [] });
const TOKENS = [KAEL, ORC, BANDIT_A, BANDIT_B];
const MEMBERS = [ANA_AT_TABLE, BIA_AT_TABLE];

const KAEL_ENTRY = soloCombatant('e-kael', KAEL.id, null, 0);
const ORC_ENTRY = soloCombatant('e-orc', ORC.id, null, 1);
const BANDITS: CombatantDto = {
  id: 'e-bandits',
  name: 'Bandido',
  tokenIds: [BANDIT_A.id, BANDIT_B.id],
  initiative: null,
  tieOrder: 2,
};

function rolling(combatants: CombatantDto[]): CombatDto {
  return vharnCombat({ rollingInitiative: true, currentCombatantId: null, combatants });
}

describe('CombatHeader while the table rolls initiative', () => {
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: String,
    });
  });

  function renderHeader(combat: CombatDto, isMaster = true, tokens: TokenDto[] = TOKENS): void {
    board.getState().apply({ kind: 'board', state: vharnBoard({ tokens, combat }) });
    const noop = (): void => undefined;
    render(
      <CombatHeader
        board={board}
        interaction={interaction}
        isMaster={isMaster}
        members={MEMBERS}
        onPrepare={noop}
        onAdd={noop}
        onTokenless={noop}
      />,
    );
  }

  const button = (name: string) => screen.getByRole('button', { name });

  it('the master reads the phase and how many are missing, with no turn yet', () => {
    renderHeader(rolling([{ ...KAEL_ENTRY, initiative: 21 }, ORC_ENTRY, BANDITS]));

    expect(screen.getByText('Rolando iniciativa')).toBeInTheDocument();
    expect(screen.getByText('Faltam 2')).toBeInTheDocument();
    expect(
      screen.getByText('Quem ficar sem iniciativa entra no fim da ordem.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Vez de')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Próximo turno' })).not.toBeInTheDocument();
  });

  it('one missing reads "Falta 1"', () => {
    renderHeader(rolling([{ ...KAEL_ENTRY, initiative: 21 }, ORC_ENTRY]));

    expect(screen.getByText('Falta 1')).toBeInTheDocument();
  });

  it('everyone rolled reads "Todos rolaram", without the sentence of who goes last', () => {
    renderHeader(
      rolling([
        { ...KAEL_ENTRY, initiative: 21 },
        { ...ORC_ENTRY, initiative: 9 },
      ]),
    );

    expect(screen.getByText('Todos rolaram')).toBeInTheDocument();
    expect(screen.queryByText(/entra no fim da ordem/)).not.toBeInTheDocument();
  });

  it('"Começar rodada 1" sends combat:beginRounds', async () => {
    renderHeader(rolling([KAEL_ENTRY, ORC_ENTRY]));

    await userEvent.click(button('Começar rodada 1'));

    expect(commands.sentAs('beginRounds')).toEqual([
      { name: 'beginRounds', ...VHARN_GRID, fields: {} },
    ]);
  });

  it('"Rolar NPCs" sends one command with the Orc and the Bandido group, never Kael', async () => {
    renderHeader(rolling([KAEL_ENTRY, ORC_ENTRY, BANDITS]));

    await userEvent.click(button('Rolar NPCs'));

    expect(commands.sentAs('rollInitiative').map(({ fields }) => fields)).toEqual([
      {
        rolls: [
          { combatantId: ORC_ENTRY.id, modifier: '' },
          { combatantId: BANDITS.id, modifier: '' },
        ],
      },
    ]);
  });

  it('with no NPC left blank "Rolar NPCs" is off', () => {
    renderHeader(rolling([KAEL_ENTRY, { ...ORC_ENTRY, initiative: 9 }]));

    expect(button('Rolar NPCs')).toBeDisabled();
  });

  it('a "Rolar NPCs" refused by the bucket says how long to wait, next to the button', async () => {
    commands.answerWith({ ok: false, failure: 'rate_limited', retryAfterSeconds: 2 });
    renderHeader(rolling([KAEL_ENTRY, ORC_ENTRY]));

    await userEvent.click(button('Rolar NPCs'));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Não deu para rolar os NPCs: muitas rolagens seguidas. Tente de novo em 2 s.',
    );
  });

  it('a player reads the phase but sees neither "Começar rodada 1" nor "Rolar NPCs"', () => {
    renderHeader(rolling([KAEL_ENTRY, ORC_ENTRY]), false);

    expect(screen.getByText('Rolando iniciativa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Começar rodada 1' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rolar NPCs' })).not.toBeInTheDocument();
  });

  it('read only (reconnecting) turns both buttons off', () => {
    interaction.getState().setReadOnly(true);
    renderHeader(rolling([KAEL_ENTRY, ORC_ENTRY]));

    expect(button('Começar rodada 1')).toBeDisabled();
    expect(button('Rolar NPCs')).toBeDisabled();
  });

  it('out of the phase the header reads the round and the turn, as before', () => {
    const entry = { ...KAEL_ENTRY, initiative: 18 };
    renderHeader(vharnCombat({ currentCombatantId: entry.id, combatants: [entry] }));

    expect(screen.queryByText('Rolando iniciativa')).not.toBeInTheDocument();
    expect(screen.getByText('Vez de')).toBeInTheDocument();
  });
});
