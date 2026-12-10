import type { BoardStateDto, TokenDto } from '@lorkarium/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { TokenContextMenu } from '@/features/board/token-context-menu';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore } from '@/stores/board-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { squarePatrol } from '../../support/patrol-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  BIA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  VHARN_GRID,
  kael,
  lyra,
  vharnBoard,
} from '../../support/table-session-fixtures';

const GOBLIN_ID = '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f';

describe('TokenOrderItems', () => {
  const BIA_VIEWER = { userId: BIA_AT_TABLE.userId, role: 'player' as const };
  const FRONT = 'Trazer para a frente';
  const UP = 'Subir um nível';
  const DOWN = 'Descer um nível';
  const BACK = 'Enviar para trás';
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: String,
    });
  });

  // Lyra under Kael under the Goblin, all on the same cell.
  function pile(): TokenDto[] {
    const cell = { col: 3, row: 4 };
    return [
      lyra({ ...cell, stackOrder: 1 }),
      kael({ ...cell, stackOrder: 2 }),
      lyra({ ...cell, id: GOBLIN_ID, name: 'Goblin', stackOrder: 3 }),
    ];
  }

  function openOn(tokenId: string, tokens: TokenDto[], viewer?: BoardStateDto['viewer']): void {
    const board = createBoardStore(VHARN.id, () => undefined);
    board
      .getState()
      .apply({ kind: 'board', state: vharnBoard({ tokens, ...(viewer && { viewer }) }) });
    render(
      <TokenContextMenu
        request={{ tokenId, x: 10, y: 10 }}
        board={board}
        interaction={interaction}
        onApplyCondition={() => undefined}
        onChangeImage={() => undefined}
        onChangeAura={() => undefined}
        onFrameRound={() => undefined}
        onClose={() => undefined}
      />,
    );
  }

  function orderGroup(): HTMLElement | null {
    return screen.queryByRole('menuitem', { name: 'Ordem' });
  }

  async function openOrder(): Promise<void> {
    await userEvent.click(screen.getByRole('menuitem', { name: 'Ordem' }));
  }

  function item(name: string): HTMLElement {
    return screen.getByRole('menuitem', { name: new RegExp(`^${name}`) });
  }

  function disabled(): string[] {
    return [FRONT, UP, DOWN, BACK].filter((name) => item(name).hasAttribute('data-disabled'));
  }

  function sent(): unknown[] {
    return commands.sentAs('restackTokens').map(({ fields }) => fields);
  }

  it('the master on the middle of a pile gets the four items with their keys, all enabled', async () => {
    openOn(KAEL_ID, pile());
    await openOrder();

    const menu = screen.getByRole('menu', { name: 'Ordem' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((entry) => entry.textContent)).toEqual([
      `${FRONT}Home`,
      `${UP}PgUp`,
      `${DOWN}PgDn`,
      `${BACK}End`,
    ]);
    expect(disabled()).toEqual([]);
  });

  it.each([
    [FRONT, 'front'],
    [UP, 'up'],
    [DOWN, 'down'],
    [BACK, 'back'],
  ])('"%s" on Kael sends the move "%s" for him', async (name, move) => {
    openOn(KAEL_ID, pile());
    await openOrder();
    await userEvent.click(item(name));

    expect(sent()).toEqual([{ tokenIds: [KAEL_ID], move }]);
  });

  it('on a token nothing overlaps, "Subir um nível" and "Descer um nível" are disabled', async () => {
    openOn(KAEL_ID, [lyra(), kael()]);
    await openOrder();

    expect(disabled()).toEqual([UP, DOWN]);
  });

  it('on the top of the pile only "Subir um nível" is disabled', async () => {
    openOn(GOBLIN_ID, pile());
    await openOrder();

    expect(disabled()).toEqual([UP]);
  });

  it('a patrolling token that walked under another can pass it', async () => {
    // Two seconds into the square, from its own cell: the walk shows at (2, 0).
    const startedAt = new Date(Date.parse(vharnBoard().at) - 2000).toISOString();
    const patrol = squarePatrol({ startedAt });
    const walker = kael({ col: 0, row: 0, stackOrder: 1, patrol });
    openOn(KAEL_ID, [walker, lyra({ col: 2, row: 0, stackOrder: 2 })]);
    await openOrder();

    expect(disabled()).toEqual([DOWN]);
  });

  it('with two of the pile selected, the command takes both', async () => {
    interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
    openOn(KAEL_ID, pile());
    await openOrder();
    await userEvent.click(item(FRONT));

    expect(sent()).toEqual([{ tokenIds: [LYRA_ID, KAEL_ID], move: 'front' }]);
  });

  it('a player on her own token gets "Ordem" and no "Camada"', () => {
    openOn(LYRA_ID, [lyra()], BIA_VIEWER);

    expect(orderGroup()).toHaveTextContent('Ordem');
    expect(screen.queryByRole('menuitem', { name: 'Camada' })).toBeNull();
  });

  it('a player with a token that is not hers in the selection has no "Ordem"', () => {
    interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
    openOn(LYRA_ID, [lyra(), kael({ canControl: false })], BIA_VIEWER);

    expect(orderGroup()).toBeNull();
  });

  it('a player has no "Ordem" on her token outside the Tokens layer', () => {
    openOn(LYRA_ID, [lyra({ layer: 'objects' })], BIA_VIEWER);

    expect(orderGroup()).toBeNull();
  });

  it('the master has "Ordem" on a token of the background', () => {
    openOn(LYRA_ID, [lyra({ layer: 'background' })]);

    expect(orderGroup()).toHaveTextContent('Ordem');
  });

  it('a spectator has no "Ordem"', () => {
    openOn(LYRA_ID, [lyra({ canControl: false })], { ...BIA_VIEWER, role: 'spectator' });

    expect(orderGroup()).toBeNull();
  });
});
