import { tokensRestackedDto, type TokenDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { expectNoTrace, hiddenTable, namesOf } from '../support/hidden-tokens';
import { envelope, eventPayload, send, silence, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

describe('token:restack over Socket.IO', () => {
  const live = useTokenTable();
  // Not about plans: the owners of Vharn and Quelm, born free, keep no ceiling of plan.
  beforeEach(async () => {
    await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
    await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
  });

  const restack = (tokenIds: string[], move: string, extra: object = {}): object => ({
    ...envelope(live.vharn.id),
    tokenIds,
    move,
    ...extra,
  });

  async function created(master: RealtimeClient, controllerId: string): Promise<string> {
    const events = recordEventsOf(master);
    await send(master, 'token:create', tokenCommandFor(live.vharn, controllerId));
    return (await createdTokenOf(events)).id;
  }

  /** Lyra (Bia) under Bram (Caio), on the same cell. */
  async function pile(master: RealtimeClient): Promise<[string, string]> {
    return [await created(master, live.bia.id), await created(master, live.caio.id)];
  }

  const topFirst = (tokens: readonly TokenDto[]): string[] =>
    [...tokens].sort((a, b) => b.stackOrder - a.stackOrder).map(({ id }) => id);

  const refused = (code: string): object => ({
    ok: false,
    error: expect.objectContaining({ code }),
  });

  it('the master bringing Lyra to the front reaches both clients and survives a restart', async () => {
    const master = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const bia = recordEventsOf(await live.atTable(live.bia, live.vharn));
    const [lyraId, bramId] = await pile(master.client);

    const ack = await send(master.client, 'token:restack', restack([lyraId], 'front'));

    expect(ack).toEqual({ ok: true, version: 3 });
    for (const recorder of [master, bia]) {
      const event = tokensRestackedDto.parse(await eventPayload(recorder, 'token:restacked'));
      expect(event.version).toBe(3);
      expect(event.stacks.map(({ tokenId }) => tokenId)).toEqual([bramId, lyraId]);
    }
    await live.restart();
    const state = await synced(await live.atTable(live.bia, live.vharn), live.vharn);
    expect(topFirst(state.tokens)).toEqual([lyraId, bramId]);
  });

  it('a player restacks their own token and is FORBIDDEN on another', async () => {
    const master = await live.atTable(live.ana, live.vharn);
    const [lyraId, bramId] = await pile(master);
    const bia = await live.atTable(live.bia, live.vharn);

    expect(await send(bia, 'token:restack', restack([bramId], 'back'))).toEqual(
      refused('FORBIDDEN'),
    );
    expect(await send(bia, 'token:restack', restack([lyraId], 'up'))).toEqual({
      ok: true,
      version: 3,
    });
  });

  it.each([
    ['a forged userId', { userId: crypto.randomUUID() }],
    ['an unknown move', { move: 'sideways' }],
    ['65 ids', { tokenIds: Array.from({ length: 65 }, () => crypto.randomUUID()) }],
  ])('a command with %s is INVALID_BODY', async (_case, extra) => {
    const master = await live.atTable(live.ana, live.vharn);
    const command = restack([crypto.randomUUID()], 'front', extra);

    expect(await send(master, 'token:restack', command)).toEqual(refused('INVALID_BODY'));
  });

  it('a token of another table is TOKEN_NOT_FOUND, with no version nor event', async () => {
    const quelm = recordEventsOf(await live.atTable(live.caio, live.quelm));
    await send(quelm.client, 'token:create', tokenCommandFor(live.quelm, live.caio.id));
    const quelmTokenId = (await createdTokenOf(quelm)).id;
    const master = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const [lyraId] = await pile(master.client);

    const command = restack([lyraId, quelmTokenId], 'front');
    const ack = await send(master.client, 'token:restack', command);

    expect(ack).toEqual(refused('TOKEN_NOT_FOUND'));
    await silence();
    expect(namesOf(master)).not.toContain('token:restacked');
    expect(namesOf(quelm)).not.toContain('token:restacked');
    expect((await synced(master.client, live.vharn)).version).toBe(2);
  });

  it('a member of Vharn alone is CAMPAIGN_NOT_FOUND on Quelm', async () => {
    const bia = await live.atTable(live.bia, live.vharn);
    const command = { ...restack([crypto.randomUUID()], 'front'), campaignId: live.quelm.id };

    expect(await send(bia, 'token:restack', command)).toEqual(refused('CAMPAIGN_NOT_FOUND'));
  });

  it('with a hidden token each audience gets its cut and Caio never gets its id', async () => {
    const table = await hiddenTable(live);

    await send(table.ana.client, 'token:restack', restack([table.loboId], 'front'));

    const forBia = tokensRestackedDto.parse(await eventPayload(table.bia, 'token:restacked'));
    expect(forBia.stacks.map(({ tokenId }) => tokenId)).toEqual([table.kaelId, table.loboId]);
    const forCaio = tokensRestackedDto.parse(await eventPayload(table.caio, 'token:restacked'));
    expect(forCaio.stacks.map(({ tokenId }) => tokenId)).toEqual([table.kaelId]);
    await silence();
    expectNoTrace(table.caio, table.loboId);
  });
});
