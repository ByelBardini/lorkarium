import type { CombatDto, TokenDto } from '@lorkarium/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import {
  TableInitiativeRulesContext,
  type TableInitiativeRules,
} from '@/features/board/table-initiative-rules';
import { CombatantList } from '@/features/combat/combatant-list';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { createTablePresenceStore } from '@/stores/table-presence-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  CAIO_AT_TABLE,
  lyra,
  soloCombatant,
  vharnBoard,
  vharnCombat,
  VHARN_GRID,
} from '../../support/table-session-fixtures';

const ROLLING: TableInitiativeRules = { playersRoll: true, formula: '1d20' };
const TYPING: TableInitiativeRules = { playersRoll: false, formula: '1d20' };
const BIA_VIEW = { viewer: { userId: BIA_AT_TABLE.userId, role: 'player' as const } };

// Bia runs Lyra; Caio runs Kael.
const LYRA = lyra();
const KAEL = lyra({
  id: 'kael-token',
  name: 'Kael',
  controllerIds: [CAIO_AT_TABLE.userId],
  canControl: false,
});
const LYRA_ENTRY = soloCombatant('e-lyra', LYRA.id, null, 0);
const KAEL_ENTRY = soloCombatant('e-kael', KAEL.id, null, 1);

function rolling(lyraInitiative: number | null = null): CombatDto {
  return vharnCombat({
    rollingInitiative: true,
    currentCombatantId: null,
    combatants: [{ ...LYRA_ENTRY, initiative: lyraInitiative }, KAEL_ENTRY],
  });
}

describe('CombatantRow and the initiative roll', () => {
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

  function renderList(
    combat: CombatDto,
    rules: TableInitiativeRules,
    isMaster: boolean,
    tokens: TokenDto[] = [LYRA, KAEL],
  ): void {
    const view = isMaster ? {} : BIA_VIEW;
    board.getState().apply({ kind: 'board', state: vharnBoard({ ...view, tokens, combat }) });
    const presence = createTablePresenceStore(VHARN.id);
    presence.setState({ members: [ANA_AT_TABLE, BIA_AT_TABLE, CAIO_AT_TABLE] });
    render(
      <TableInitiativeRulesContext.Provider value={rules}>
        <CombatantList
          board={board}
          presence={presence}
          interaction={interaction}
          isMaster={isMaster}
        />
      </TableInitiativeRulesContext.Provider>,
    );
  }

  const rowOf = (name: string): HTMLElement => {
    const row = screen.getByText(name).closest('li');
    if (!row) throw new Error(`no row holds "${name}": expected a tracker entry`);
    return row;
  };
  const dice = (name: string) =>
    screen.queryByRole('button', { name: `Rolar iniciativa de ${name}` });

  it('Bia, with the table rolling, reads her blank box and rolls only her own Lyra', () => {
    renderList(rolling(), ROLLING, false);

    expect(screen.queryByRole('textbox', { name: 'Iniciativa de Lyra' })).not.toBeInTheDocument();
    expect(within(rowOf('Lyra')).getByText('—')).toBeInTheDocument();
    expect(dice('Lyra')).toBeInTheDocument();
    expect(dice('Kael')).not.toBeInTheDocument();
  });

  it('Bia has no dice on a Lyra that already rolled', () => {
    renderList(rolling(14), ROLLING, false);

    expect(within(rowOf('Lyra')).getByText('14')).toBeInTheDocument();
    expect(dice('Lyra')).not.toBeInTheDocument();
  });

  it('with the table option off Bia types her Lyra as before, with no dice', () => {
    renderList(rolling(), TYPING, false);

    expect(screen.getByRole('textbox', { name: 'Iniciativa de Lyra' })).toBeInTheDocument();
    expect(dice('Lyra')).not.toBeInTheDocument();
  });

  it('the master types and rolls every entry, in the phase or out of it', () => {
    const rounds = vharnCombat({
      currentCombatantId: KAEL_ENTRY.id,
      combatants: [
        { ...LYRA_ENTRY, initiative: 14 },
        { ...KAEL_ENTRY, initiative: 9 },
      ],
    });
    renderList(rounds, TYPING, true);

    expect(screen.getByRole('textbox', { name: 'Iniciativa de Kael' })).toBeInTheDocument();
    expect(dice('Kael')).toBeInTheDocument();
    expect(dice('Lyra')).toBeInTheDocument();
  });

  it('the dice of a row sends combat:rollInitiative with that entry and its modifier', async () => {
    renderList(rolling(), ROLLING, true);

    await userEvent.click(dice('Kael')!);
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Modificador de iniciativa de Kael' }),
      '5+1d6{Enter}',
    );

    expect(commands.sentAs('rollInitiative').map(({ fields }) => fields)).toEqual([
      { rolls: [{ combatantId: KAEL_ENTRY.id, modifier: '5+1d6' }] },
    ]);
  });

  it('a refused roll says why in the popover', async () => {
    commands.answerWith({ ok: false, failure: 'initiative_already_set' });
    renderList(rolling(), ROLLING, false);

    await userEvent.click(dice('Lyra')!);
    const field = screen.getByRole('textbox', { name: 'Modificador de iniciativa de Lyra' });
    await userEvent.type(field, '{Enter}');

    expect(field).toHaveAccessibleDescription('Essa iniciativa já foi rolada.');
  });

  it('read only (a spectator, or reconnecting) shows no dice', () => {
    interaction.getState().setReadOnly(true);
    renderList(rolling(), ROLLING, true);

    expect(dice('Kael')).not.toBeInTheDocument();
    expect(dice('Lyra')).not.toBeInTheDocument();
  });
});
