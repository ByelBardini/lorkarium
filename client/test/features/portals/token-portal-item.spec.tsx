import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu';
import { TokenPortalItem } from '@/features/portals/token-portal-item';
import { TOWER_STAIRS_ID } from '../../support/portal-fixtures';
import { BRAM_ID, PortalTable, bram } from '../../support/portal-table';
import { BIA_AT_TABLE, KAEL_ID, LYRA_ID, kael, lyra } from '../../support/table-session-fixtures';

describe('TokenPortalItem', () => {
  let table: PortalTable;

  beforeEach(() => {
    table = new PortalTable({
      tokens: [lyra({ col: 5, row: 4 }), kael({ col: 6, row: 4 }), bram()],
    });
  });

  function openOn(tokenId: string, targetIds: readonly string[] = [tokenId]): void {
    const token = table.tokenOf(tokenId);
    if (!token) throw new Error(`token ${tokenId} is not on the board; expected one of the table`);
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <TokenPortalItem
            token={token}
            targetIds={targetIds}
            board={table.board}
            interaction={table.interaction}
          />
        </DropdownMenuContent>
      </DropdownMenu>,
    );
  }

  const item = () => screen.queryByRole('menuitem', { name: 'Atravessar portal' });
  const choose = () => userEvent.click(screen.getByRole('menuitem', { name: 'Atravessar portal' }));

  it('on a token of Bia standing on a portal, it takes her across', async () => {
    openOn(LYRA_ID);

    await choose();

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
  });

  it('right after arriving on the other end, it takes her back', async () => {
    table.receive({
      type: 'tokensTeleported',
      payload: { moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] },
    });
    openOn(LYRA_ID);

    await choose();

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
  });

  it('with several selected, those on the same end go; the others stay', async () => {
    openOn(LYRA_ID, [BRAM_ID, LYRA_ID, KAEL_ID]);

    await choose();

    expect(table.crossings()).toEqual([
      { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID, KAEL_ID] },
    ]);
  });

  it('a selected token standing on the other end of the pair stays', async () => {
    table.show({ tokens: [lyra({ col: 5, row: 4 }), kael({ col: 12, row: 8 })] });
    openOn(LYRA_ID, [LYRA_ID, KAEL_ID]);

    await choose();

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
  });

  it('a selected token of someone else stays', async () => {
    table.show({
      tokens: [lyra({ col: 5, row: 4 }), kael({ col: 6, row: 4, canControl: false })],
    });
    openOn(LYRA_ID, [LYRA_ID, KAEL_ID]);

    await choose();

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
  });

  it('beside a portal there is no item', () => {
    openOn(BRAM_ID);

    expect(item()).not.toBeInTheDocument();
  });

  it('on a token Bia does not control there is no item', () => {
    table.show({ tokens: [lyra({ col: 5, row: 4, canControl: false })] });
    openOn(LYRA_ID);

    expect(item()).not.toBeInTheDocument();
  });

  it('a spectator has no item', () => {
    table.show({
      viewer: { userId: BIA_AT_TABLE.userId, role: 'spectator' },
      tokens: [lyra({ col: 5, row: 4 })],
    });
    openOn(LYRA_ID);

    expect(item()).not.toBeInTheDocument();
  });

  it('offline it is there and does nothing', () => {
    act(() => table.interaction.getState().setReadOnly(true));
    openOn(LYRA_ID);

    expect(item()).toHaveAttribute('aria-disabled', 'true');
  });

  it('refused, the question opens with the reason, to try again', async () => {
    table.commands.answerWith({ ok: false, failure: 'no_free_cells' });
    openOn(LYRA_ID);

    await choose();

    expect(table.interaction.getState().portalQuestion).toMatchObject({
      tokenIds: [LYRA_ID],
      failure: 'no_free_cells',
    });
  });
});
