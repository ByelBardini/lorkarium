import { beforeEach, describe, expect, it } from 'vitest';
import {
  createPortalCommandDto,
  crossPortalCommandDto,
  updatePortalCommandDto,
} from '@lorkarium/contracts';
import { BoardCommandSender } from '@/services/board-command-sender';
import { RealtimePortalCommands } from '@/services/portal-commands';
import { RealtimeTableBoardCommands } from '@/services/table-board-commands';
import { TOWER_STAIRS_ID, towerStairs, towerStairsContent } from '../support/portal-fixtures';
import { RealtimeTransportFake } from '../support/realtime-transport-fake';
import { KAEL_ID, LYRA_ID, VHARN_GRID } from '../support/table-session-fixtures';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';
const BASE = { actionId: ACTION_ID, ...VHARN_GRID };

describe('RealtimePortalCommands', () => {
  let transport: RealtimeTransportFake;
  let commands: RealtimePortalCommands;

  beforeEach(() => {
    transport = new RealtimeTransportFake();
    commands = new RealtimePortalCommands(new BoardCommandSender(transport, () => ACTION_ID));
  });

  it('createPortal sends portal:create with the content and hidden, and answers the new id', async () => {
    const result = commands.createPortal(VHARN_GRID, towerStairsContent(), true);
    expect(transport.sent).toEqual([
      { event: 'portal:create', payload: { ...BASE, portal: towerStairsContent(), hidden: true } },
    ]);
    expect(createPortalCommandDto.safeParse(transport.sent[0]?.payload).success).toBe(true);
    await transport.answerAck(
      { ok: true, version: 5, createdIds: [TOWER_STAIRS_ID] },
      'portal:create',
    );
    expect(await result).toEqual({ ok: true, version: 5, createdIds: [TOWER_STAIRS_ID] });
  });

  it('updatePortal sends the whole content, and what the pair must still have when undoing', () => {
    const renamed = towerStairsContent({ name: 'Alçapão' });
    void commands.updatePortal(VHARN_GRID, TOWER_STAIRS_ID, renamed);
    void commands.updatePortal(VHARN_GRID, TOWER_STAIRS_ID, towerStairsContent(), renamed);
    const target = { ...BASE, portalId: TOWER_STAIRS_ID };
    expect(transport.sent).toEqual([
      { event: 'portal:update', payload: { ...target, portal: renamed } },
      {
        event: 'portal:update',
        payload: { ...target, portal: towerStairsContent(), expect: renamed },
      },
    ]);
  });

  it('a confirmed pair given as content goes without its id and hidden, which the strict DTO refuses', () => {
    void commands.updatePortal(VHARN_GRID, TOWER_STAIRS_ID, towerStairs(), towerStairs());
    const payload = transport.sent[0]?.payload;
    expect(payload).toEqual({
      ...BASE,
      portalId: TOWER_STAIRS_ID,
      portal: towerStairsContent(),
      expect: towerStairsContent(),
    });
    expect(updatePortalCommandDto.safeParse(payload).success).toBe(true);
  });

  it('setPortalHidden sends portal:setHidden with the pair and the choice', () => {
    void commands.setPortalHidden(VHARN_GRID, TOWER_STAIRS_ID, true);
    expect(transport.sent).toEqual([
      {
        event: 'portal:setHidden',
        payload: { ...BASE, portalId: TOWER_STAIRS_ID, hidden: true },
      },
    ]);
  });

  it('deletePortal sends the pair, with the content it must still have when undoing', () => {
    void commands.deletePortal(VHARN_GRID, TOWER_STAIRS_ID);
    void commands.deletePortal(VHARN_GRID, TOWER_STAIRS_ID, towerStairs());
    const target = { ...BASE, portalId: TOWER_STAIRS_ID };
    expect(transport.sent).toEqual([
      { event: 'portal:delete', payload: target },
      { event: 'portal:delete', payload: { ...target, expect: towerStairsContent() } },
    ]);
  });

  it('crossPortal sends portal:cross with every token of the group', () => {
    void commands.crossPortal(VHARN_GRID, TOWER_STAIRS_ID, [KAEL_ID, LYRA_ID]);
    const payload = transport.sent[0]?.payload;
    expect(transport.sent).toEqual([
      {
        event: 'portal:cross',
        payload: { ...BASE, portalId: TOWER_STAIRS_ID, tokenIds: [KAEL_ID, LYRA_ID] },
      },
    ]);
    expect(crossPortalCommandDto.safeParse(payload).success).toBe(true);
  });

  it.each([
    ['NOT_ON_PORTAL', 'not_on_portal'],
    ['PORTAL_NOT_FOUND', 'portal_not_found'],
    ['PORTAL_ENDS_OVERLAP', 'portal_ends_overlap'],
    ['NO_FREE_CELLS', 'no_free_cells'],
    ['STALE_UNDO', 'stale_undo'],
  ])('a refusal with %s is the %s failure', async (code, failure) => {
    const result = commands.crossPortal(VHARN_GRID, TOWER_STAIRS_ID, [KAEL_ID]);
    await transport.answerAck({ ok: false, error: { code, message: 'x' } }, 'portal:cross');
    expect(await result).toEqual({ ok: false, failure });
  });

  it('an ack that never comes in 5 s is offline', async () => {
    const result = commands.crossPortal(VHARN_GRID, TOWER_STAIRS_ID, [KAEL_ID]);
    await transport.timeOutAck('portal:cross');
    expect(await result).toEqual({ ok: false, failure: 'offline' });
  });
});

describe('RealtimeTableBoardCommands with portals', () => {
  it('the commands of the open table send the five portal commands', () => {
    const transport = new RealtimeTransportFake();
    const table = new RealtimeTableBoardCommands(transport, () => ACTION_ID);
    void table.createPortal(VHARN_GRID, towerStairsContent(), false);
    void table.updatePortal(VHARN_GRID, TOWER_STAIRS_ID, towerStairsContent());
    void table.setPortalHidden(VHARN_GRID, TOWER_STAIRS_ID, false);
    void table.deletePortal(VHARN_GRID, TOWER_STAIRS_ID);
    void table.crossPortal(VHARN_GRID, TOWER_STAIRS_ID, [KAEL_ID]);
    expect(transport.sent.map(({ event }) => event)).toEqual([
      'portal:create',
      'portal:update',
      'portal:setHidden',
      'portal:delete',
      'portal:cross',
    ]);
  });
});
