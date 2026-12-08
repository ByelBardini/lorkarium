import type { CombatantDto, CombatDto } from '@lorkarium/contracts';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import {
  TableInitiativeRulesContext,
  type TableInitiativeRules,
} from '@/features/board/table-initiative-rules';
import { InitiativePrompt } from '@/features/combat/initiative-prompt';
import { initiativeModifierKeyOf } from '@/lib/initiative-modifier-memory';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { createTablePresenceStore, type TablePresenceStore } from '@/stores/table-presence-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { StorageFake } from '../../support/storage-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  BIA_AT_TABLE,
  eventAt,
  lyra,
  soloCombatant,
  vharnBoard,
  vharnCombat,
  VHARN_GRID,
} from '../../support/table-session-fixtures';

const ROLLING: TableInitiativeRules = { playersRoll: true, formula: '1d20' };
const BIA_VIEW = { viewer: { userId: BIA_AT_TABLE.userId, role: 'player' as const } };
const KAEL = lyra({ id: 'kael-token', name: 'Kael' });
const LOBO = lyra({ id: 'lobo-token', name: 'Lobo' });
const ORIN = lyra({ id: 'orin-token', name: 'Orin' });
const KAEL_ENTRY = soloCombatant('e-kael', KAEL.id, null, 0);
const LOBO_ENTRY = soloCombatant('e-lobo', LOBO.id, null, 1);
const ORIN_ENTRY = soloCombatant('e-orin', ORIN.id, null, 2);
const KAEL_KEY = initiativeModifierKeyOf({
  accountId: BIA_AT_TABLE.userId,
  campaignId: VHARN.id,
  tokenId: KAEL.id,
});

function rolling(...combatants: CombatantDto[]): CombatDto {
  return vharnCombat({ rollingInitiative: true, currentCombatantId: null, combatants });
}

describe('InitiativePrompt: the prompt rolls, goes away and comes back', () => {
  let board: StoreApi<BoardStore>;
  let presence: StoreApi<TablePresenceStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;
  let storage: StorageFake;
  let version: number;

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    presence = createTablePresenceStore(VHARN.id);
    presence.setState({ status: 'live' });
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: String,
    });
    storage = new StorageFake();
    version = 4;
  });

  function show(combat: CombatDto, rules: TableInitiativeRules = ROLLING): void {
    const tokens = [KAEL, LOBO, ORIN];
    board.getState().apply({ kind: 'board', state: vharnBoard({ ...BIA_VIEW, tokens, combat }) });
    const memory = { storage, accountId: BIA_AT_TABLE.userId, campaignId: VHARN.id };
    render(
      <TableInitiativeRulesContext.Provider value={rules}>
        <InitiativePrompt table={{ board, presence }} interaction={interaction} memory={memory} />
      </TableInitiativeRulesContext.Provider>,
    );
  }

  function updated(combat: CombatDto): void {
    version += 1;
    act(() =>
      board.getState().apply({
        kind: 'boardEvent',
        event: eventAt(version, { type: 'combatUpdated', payload: { combat } }),
      }),
    );
  }

  const prompt = () => screen.queryByRole('region', { name: 'Role sua iniciativa' });
  const modifierOf = (name: string) =>
    screen.getByRole('textbox', { name: `Modificador de iniciativa de ${name}` });
  const rowOf = (name: string): HTMLElement => {
    const row = screen.getByText(name).closest('li');
    if (!row) throw new Error(`no row holds "${name}": expected a prompt row`);
    return row;
  };
  const rollOf = (name: string) => within(rowOf(name)).getByRole('button', { name: /Rolar/ });

  it('shows a row for each blank entry of Bia, Kael with the remembered modifier', () => {
    storage.setItem(KAEL_KEY, '5+1d6');
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    expect(prompt()).toBeInTheDocument();
    expect(modifierOf('Kael')).toHaveValue('5+1d6');
    expect(modifierOf('Lobo')).toHaveValue('');
    expect(within(rowOf('Kael')).getByText('1d20 +')).toBeInTheDocument();
  });

  it('with the table option off there is no prompt', () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY), { playersRoll: false, formula: '1d20' });

    expect(prompt()).not.toBeInTheDocument();
  });

  it('"Rolar" sends combat:rollInitiative with that entry and its modifier', async () => {
    storage.setItem(KAEL_KEY, '5+1d6');
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.click(rollOf('Kael'));

    expect(commands.sentAs('rollInitiative').map(({ fields }) => fields)).toEqual([
      { rolls: [{ combatantId: 'e-kael', modifier: '5+1d6' }] },
    ]);
  });

  it('the confirmed roll shows 21 on the row and remembers the modifier', async () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));
    commands.hold();
    await userEvent.type(modifierOf('Kael'), '5+1d6');
    await userEvent.click(rollOf('Kael'));

    updated(rolling({ ...KAEL_ENTRY, initiative: 21 }, LOBO_ENTRY));
    await act(async () => commands.release());

    expect(within(rowOf('Kael')).getByText('21')).toBeInTheDocument();
    expect(storage.getItem(KAEL_KEY)).toBe('5+1d6');
  });

  it('a refused roll remembers nothing', async () => {
    commands.answerWith({ ok: false, failure: 'invalid_initiative' });
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.type(modifierOf('Kael'), '900');
    await userEvent.click(rollOf('Kael'));

    expect(storage.getItem(KAEL_KEY)).toBeNull();
  });

  it('once every entry has a value the prompt goes away', async () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));
    await userEvent.click(rollOf('Kael'));
    updated(rolling({ ...KAEL_ENTRY, initiative: 21 }, LOBO_ENTRY));
    expect(prompt()).toBeInTheDocument();

    updated(rolling({ ...KAEL_ENTRY, initiative: 21 }, { ...LOBO_ENTRY, initiative: 9 }));

    expect(prompt()).not.toBeInTheDocument();
  });

  it('a value the master gave takes the row away', () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    updated(rolling(KAEL_ENTRY, { ...LOBO_ENTRY, initiative: 9 }));

    expect(screen.queryByText('Lobo')).not.toBeInTheDocument();
    expect(screen.getByText('Kael')).toBeInTheDocument();
  });

  it('"Rolar depois" hides it, and a new blank entry brings it back', async () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.click(screen.getByRole('button', { name: 'Rolar depois' }));
    expect(prompt()).not.toBeInTheDocument();
    updated(rolling(KAEL_ENTRY, LOBO_ENTRY, { ...ORIN_ENTRY, initiative: 3 }));
    expect(prompt()).not.toBeInTheDocument();

    updated(rolling(KAEL_ENTRY, LOBO_ENTRY, ORIN_ENTRY));
    expect(prompt()).toBeInTheDocument();
    expect(modifierOf('Orin')).toBeInTheDocument();
  });

  it('INITIATIVE_ALREADY_SET says on the row that the master gave it', async () => {
    commands.answerWith({ ok: false, failure: 'initiative_already_set' });
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.click(rollOf('Lobo'));

    expect(modifierOf('Lobo')).toHaveAccessibleDescription('O mestre já deu a iniciativa de Lobo.');
  });

  it('an unreadable modifier is refused on the row, before anything is sent', async () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.type(modifierOf('Kael'), '5+d');
    await userEvent.click(rollOf('Kael'));

    expect(commands.sentAs('rollInitiative')).toEqual([]);
    expect(modifierOf('Kael')).toHaveAttribute('aria-invalid', 'true');
  });

  it('disconnected, it says so and sends nothing', async () => {
    presence.setState({ status: 'reconnecting' });
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    expect(within(prompt()!).getByRole('status')).toHaveTextContent(
      'Sem conexão com a mesa. Reconectando…',
    );
    expect(rollOf('Kael')).toBeDisabled();
    await userEvent.click(rollOf('Kael'));
    expect(commands.sentAs('rollInitiative')).toEqual([]);
  });

  it('Enter in the field rolls that row', async () => {
    show(rolling(KAEL_ENTRY, LOBO_ENTRY));

    await userEvent.type(modifierOf('Lobo'), '2{Enter}');

    expect(commands.sentAs('rollInitiative').map(({ fields }) => fields)).toEqual([
      { rolls: [{ combatantId: 'e-lobo', modifier: '2' }] },
    ]);
  });
});
