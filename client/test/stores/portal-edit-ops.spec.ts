import { beforeEach, describe, expect, it } from 'vitest';
import { runPortalOp } from '@/stores/portal-edit-ops';
import { TOWER_STAIRS_ID, towerStairsContent } from '../support/portal-fixtures';
import { TableBoardCommandsFake } from '../support/table-board-commands-fake';
import { VHARN_GRID } from '../support/table-session-fixtures';

const NEW_ID = 'd4c5b6a7-e8f9-4a0b-8c1d-2e3f4a5b6c7d';
const IMAGE_ID = 'e5d6c7b8-f9a0-4b1c-9d2e-3f4a5b6c7d8e';
const STAIRS = towerStairsContent({
  a: { col: 5, row: 4, width: 2, height: 1, imageAssetId: IMAGE_ID },
});

describe('runPortalOp', () => {
  let commands: TableBoardCommandsFake;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
  });

  it('a pair put back is created with its name, color, sizes, images and hidden, and maps its new id', async () => {
    commands.answerWith({ ok: true, version: 3, createdIds: [NEW_ID] });

    const result = await runPortalOp(
      { kind: 'portalAdded', id: TOWER_STAIRS_ID, portal: STAIRS, hidden: true },
      VHARN_GRID,
      commands,
    );

    expect(commands.sent).toEqual([
      { name: 'createPortal', ...VHARN_GRID, fields: { portal: STAIRS, hidden: true } },
    ]);
    expect(result).toEqual({ ok: true, mapping: { [TOWER_STAIRS_ID]: NEW_ID } });
  });

  it('a pair taken off is deleted expecting the content it had', async () => {
    await runPortalOp(
      { kind: 'portalRemoved', id: TOWER_STAIRS_ID, portal: STAIRS, hidden: false },
      VHARN_GRID,
      commands,
    );

    expect(commands.sent).toEqual([
      {
        name: 'deletePortal',
        ...VHARN_GRID,
        fields: { portalId: TOWER_STAIRS_ID, expect: STAIRS },
      },
    ]);
  });

  it('a change sends the new content expecting the old one', async () => {
    const renamed = { ...STAIRS, name: 'Alçapão' };

    const result = await runPortalOp(
      { kind: 'portalChanged', id: TOWER_STAIRS_ID, from: STAIRS, to: renamed },
      VHARN_GRID,
      commands,
    );

    expect(commands.sent).toEqual([
      {
        name: 'updatePortal',
        ...VHARN_GRID,
        fields: { portalId: TOWER_STAIRS_ID, portal: renamed, expect: STAIRS },
      },
    ]);
    expect(result).toEqual({ ok: true, mapping: {} });
  });

  it('refused, it says why and maps nothing', async () => {
    commands.answerWith({ ok: false, failure: 'stale_undo' });

    const result = await runPortalOp(
      { kind: 'portalRemoved', id: TOWER_STAIRS_ID, portal: STAIRS, hidden: false },
      VHARN_GRID,
      commands,
    );

    expect(result).toEqual({ ok: false, failure: 'stale_undo' });
  });
});
