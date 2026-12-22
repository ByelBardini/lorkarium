import { beforeEach, describe, expect, it } from 'vitest';
import { PortalsDao } from '../../src/modules/portals/portals.dao';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { setAccountPlan } from '../support/account-plans';
import { envelope, eventPayload, send, silence, synced } from '../support/live-table';
import { towerStairs, towerStairsPo } from '../support/portals-factories';
import {
  cellsOf,
  cross,
  portalOn,
  portalsSeen,
  refusal,
  tokenOnStairs,
} from '../support/portals-live';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();

const TRAPDOOR = towerStairs({ name: 'Alçapão', color: 'moss' });
const CLOSET = { col: 12, row: 8, width: 1, height: 1, imageAssetId: null };
/** The tower stairs leaving by a single cell, (12, 8). */
const NARROW = towerStairs({ b: CLOSET });
const MISSING_ID = '0b5e3c1a-7d2f-4e68-9a4b-1c2d3e4f5a6b';

let ana: RealtimeClient;
let bia: RealtimeClient;

// Not about plans: the owners of Vharn and Quelm, born free, would have no portal at all.
beforeEach(async () => {
  await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
  await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
  ana = await live.atTable(live.ana, live.vharn);
  bia = await live.atTable(live.bia, live.vharn);
});

async function spectatorOfVharn(): Promise<RealtimeClient> {
  const duda = await live.signUp('Duda');
  await live.joinAsSpectator(duda, live.vharn);
  return live.atTable(duda, live.vharn);
}

describe('crossing a pair of portals over Socket.IO', () => {
  it('Bia stops on the end A, crosses and crosses back; Ana and Caio hear each teleport', async () => {
    const caio = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const stairsId = await portalOn(ana, live.vharn);
    expect(await eventPayload(caio, 'portal:created')).toMatchObject({
      portal: { ...towerStairs(), id: stairsId, hidden: false },
    });
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id, { col: 2, row: 4 });
    const step = { tokenId: lyraId, col: 3, row: 4 };
    expect(await send(bia, 'token:move', { ...envelope(live.vharn.id), ...step })).toMatchObject({
      ok: true,
    });

    const going = [recordEventsOf(ana), recordEventsOf(caio.client)];
    const there = await cross(bia, live.vharn, stairsId, [lyraId]);
    for (const recorder of going) {
      expect(await eventPayload(recorder, 'token:teleportedMany')).toMatchObject({
        version: there.ok && there.version,
        moves: [{ tokenId: lyraId, col: 12, row: 8 }],
      });
    }

    const returning = [recordEventsOf(ana), recordEventsOf(caio.client)];
    const back = await cross(bia, live.vharn, stairsId, [lyraId]);
    for (const recorder of returning) {
      expect(await eventPayload(recorder, 'token:teleportedMany')).toMatchObject({
        version: back.ok && back.version,
        moves: [{ tokenId: lyraId, col: 4, row: 4 }],
      });
    }
    expect(await cellsOf(bia, live.vharn, [lyraId])).toEqual([[4, 4]]);
  });

  it('Bia and Caio crossing at once to a single cell come out on different cells', async () => {
    const caio = await live.atTable(live.caio, live.vharn);
    const stairsId = await portalOn(ana, live.vharn, { portal: NARROW });
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    const kaelId = await tokenOnStairs(ana, live.vharn, live.caio.id, { col: 4, name: 'Kael' });

    const acks = await Promise.all([
      cross(bia, live.vharn, stairsId, [lyraId]),
      cross(caio, live.vharn, stairsId, [kaelId]),
    ]);

    expect(acks.map(({ ok }) => ok)).toEqual([true, true]);
    const [lyra, kael] = await cellsOf(ana, live.vharn, [lyraId, kaelId]);
    expect(lyra).toEqual([12, 8]);
    expect(kael).not.toEqual(lyra);
    expect(kael?.[0]).toBeGreaterThanOrEqual(11);
  });

  it('a wall the master raises around the exit holds for the very next crossing', async () => {
    const stairsId = await portalOn(ana, live.vharn, { portal: NARROW });
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    await tokenOnStairs(ana, live.vharn, live.ana.id, { col: 12, row: 8, name: 'Estátua' });
    // This crossing leaves the walls of the grid (none) in memory.
    expect(await cross(ana, live.vharn, stairsId, [lyraId])).toMatchObject({ ok: true });
    const onStairs = { ...envelope(live.vharn.id), tokenId: lyraId, col: 3, row: 4 };
    await send(ana, 'token:move', onStairs);

    const around = { kind: 'wall', shape: 'rectangle', x: 12, y: 8, width: 1, height: 1 };
    const raised = await send(ana, 'wall:createMany', {
      ...envelope(live.vharn.id),
      walls: [around],
    });
    expect(raised).toMatchObject({ ok: true });

    expect(await cross(ana, live.vharn, stairsId, [lyraId])).toEqual(
      refusal('NO_FREE_CELLS', 'There are no free cells around there'),
    );
    expect(await cellsOf(bia, live.vharn, [lyraId])).toEqual([[3, 4]]);
  });

  it('the 5th crossing in a row of one connection is RATE_LIMITED; other commands and people go on', async () => {
    const stairsId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);

    const acks = [];
    for (let sent = 0; sent < 5; sent += 1) {
      acks.push(await cross(bia, live.vharn, stairsId, [lyraId]));
    }

    expect(acks.slice(0, 4).map(({ ok }) => ok)).toEqual([true, true, true, true]);
    expect(acks[4]).toEqual(refusal('RATE_LIMITED', 'Too many commands in a row'));
    const step = { ...envelope(live.vharn.id), tokenId: lyraId, col: 3, row: 4 };
    expect(await send(bia, 'token:move', step)).toMatchObject({ ok: true });
    expect(await cross(ana, live.vharn, stairsId, [lyraId])).toMatchObject({ ok: true });
  });
});

describe('the portals of the board:sync', () => {
  it('Ana gets the visible and the hidden pair; Bia and the spectator, nothing of the hidden one', async () => {
    const stairsId = await portalOn(ana, live.vharn);
    const trapdoorId = await portalOn(ana, live.vharn, { portal: TRAPDOOR, hidden: true });
    const duda = await spectatorOfVharn();

    expect(await portalsSeen(ana, live.vharn)).toEqual([
      { ...towerStairs(), id: stairsId, hidden: false },
      { ...TRAPDOOR, id: trapdoorId, hidden: true },
    ]);
    for (const client of [bia, duda]) {
      const state = await synced(client, live.vharn);
      expect(state.portals.map(({ id }) => id)).toEqual([stairsId]);
      expect(JSON.stringify(state)).not.toContain(trapdoorId);
      expect(JSON.stringify(state)).not.toContain('Alçapão');
    }
  });

  it('Ana editing, hiding, showing and deleting the pair is what the next sync of Bia brings', async () => {
    const portalId = await portalOn(ana, live.vharn);
    const base = (): object => ({ ...envelope(live.vharn.id), portalId });

    await send(ana, 'portal:update', { ...base(), portal: TRAPDOOR, expect: towerStairs() });
    expect(await portalsSeen(bia, live.vharn)).toEqual([
      { ...TRAPDOOR, id: portalId, hidden: false },
    ]);
    await send(ana, 'portal:setHidden', { ...base(), hidden: true });
    expect(await portalsSeen(bia, live.vharn)).toEqual([]);
    await send(ana, 'portal:setHidden', { ...base(), hidden: false });
    expect(await portalsSeen(bia, live.vharn)).toHaveLength(1);
    expect(await send(ana, 'portal:delete', base())).toMatchObject({ ok: true });
    expect(await portalsSeen(ana, live.vharn)).toEqual([]);
  });
});

describe('who may command the portals', () => {
  it.each([
    ['portal:create', () => ({ portal: TRAPDOOR, hidden: false })],
    ['portal:update', (portalId: string) => ({ portalId, portal: TRAPDOOR })],
    ['portal:setHidden', (portalId: string) => ({ portalId, hidden: true })],
    ['portal:delete', (portalId: string) => ({ portalId })],
  ])(
    'Bia, a player, sending %s is FORBIDDEN and the pair stays as it was',
    async (event, fields) => {
      const portalId = await portalOn(ana, live.vharn);
      const before = await portalsSeen(ana, live.vharn);

      const ack = await send(bia, event, { ...envelope(live.vharn.id), ...fields(portalId) });

      expect(ack).toEqual(refusal('FORBIDDEN'));
      expect(await portalsSeen(ana, live.vharn)).toEqual(before);
    },
  );

  it('a spectator crossing is FORBIDDEN, and so is Caio with the token of Bia', async () => {
    const stairsId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    const duda = await spectatorOfVharn();
    const caio = await live.atTable(live.caio, live.vharn);

    expect(await cross(duda, live.vharn, stairsId, [lyraId])).toEqual(refusal('FORBIDDEN'));
    expect(await cross(caio, live.vharn, stairsId, [lyraId])).toEqual(refusal('FORBIDDEN'));
    expect(await cellsOf(ana, live.vharn, [lyraId])).toEqual([[3, 4]]);
  });

  it('someone outside the table gets CAMPAIGN_NOT_FOUND on creating and on crossing', async () => {
    const stairsId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    const outsider = await live.connect(await live.signUp('Duda'));
    const creation = { ...envelope(live.vharn.id), portal: TRAPDOOR, hidden: false };

    expect(await send(outsider, 'portal:create', creation)).toEqual(refusal('CAMPAIGN_NOT_FOUND'));
    expect(await cross(outsider, live.vharn, stairsId, [lyraId])).toEqual(
      refusal('CAMPAIGN_NOT_FOUND'),
    );
    expect(await portalsSeen(ana, live.vharn)).toHaveLength(1);
  });

  it('a hidden pair answers Bia exactly as a missing one, while Ana crosses it', async () => {
    const trapdoorId = await portalOn(ana, live.vharn, { portal: TRAPDOOR, hidden: true });
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);

    const hidden = await cross(bia, live.vharn, trapdoorId, [lyraId]);
    const missing = await cross(bia, live.vharn, MISSING_ID, [lyraId]);

    expect(hidden).toEqual({
      ok: false,
      error: { code: 'PORTAL_NOT_FOUND', message: 'Portal not found' },
    });
    expect(hidden).toEqual(missing);
    expect(await cross(ana, live.vharn, trapdoorId, [lyraId])).toMatchObject({ ok: true });
  });

  it('Quelm cannot edit, delete nor cross the pair of Vharn: PORTAL_NOT_FOUND, and it stays', async () => {
    const portalId = await portalOn(ana, live.vharn);
    const caio = await live.atTable(live.caio, live.quelm);
    const kaelId = await tokenOnStairs(caio, live.quelm, live.caio.id);
    const fromQuelm = (): object => ({ ...envelope(live.quelm.id), portalId });

    const refused = [
      await send(caio, 'portal:update', { ...fromQuelm(), portal: TRAPDOOR }),
      await send(caio, 'portal:setHidden', { ...fromQuelm(), hidden: true }),
      await send(caio, 'portal:delete', fromQuelm()),
      await cross(caio, live.quelm, portalId, [kaelId]),
    ];

    expect(refused).toEqual(refused.map(() => refusal('PORTAL_NOT_FOUND')));
    expect(await portalsSeen(ana, live.vharn)).toEqual([
      { ...towerStairs(), id: portalId, hidden: false },
    ]);
    expect(await portalsSeen(caio, live.quelm)).toEqual([]);
    expect(await cellsOf(caio, live.quelm, [kaelId])).toEqual([[3, 4]]);
  });
});

describe('what the edge refuses, and what it answers twice', () => {
  const end = towerStairs().a;

  it.each([
    ['a side of 11 cells', { portal: towerStairs({ a: { ...end, width: 11 } }) }],
    ['half a cell', { portal: towerStairs({ a: { ...end, height: 1.5 } }) }],
    ['a forged userId', { portal: towerStairs(), userId: MISSING_ID }],
  ])('%s is INVALID_BODY, with no new version nor event', async (_what, fields) => {
    const events = recordEventsOf(bia);
    const { version } = await synced(ana, live.vharn);

    const ack = await send(ana, 'portal:create', {
      ...envelope(live.vharn.id),
      hidden: false,
      ...fields,
    });

    expect(ack).toEqual(refusal('INVALID_BODY'));
    await silence();
    expect(events.events).toEqual([]);
    expect(await synced(ana, live.vharn)).toMatchObject({ version, portals: [] });
  });

  it('the same portal:create sent twice creates one pair and answers the same', async () => {
    const creation = { ...envelope(live.vharn.id), portal: towerStairs(), hidden: false };

    const first = await send(ana, 'portal:create', creation);
    const second = await send(ana, 'portal:create', creation);

    expect(first).toMatchObject({ ok: true, createdIds: [expect.any(String)] });
    expect(second).toEqual(first);
    expect(await portalsSeen(ana, live.vharn)).toHaveLength(1);
  });

  it('the same portal:cross sent twice, even at once, does not bring the token back', async () => {
    const stairsId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    const again = { actionId: crypto.randomUUID() };

    const [first, second] = await Promise.all([
      cross(bia, live.vharn, stairsId, [lyraId], again),
      cross(bia, live.vharn, stairsId, [lyraId], again),
    ]);

    expect(first).toMatchObject({ ok: true });
    expect(second).toEqual(first);
    expect(await cellsOf(bia, live.vharn, [lyraId])).toEqual([[12, 8]]);
  });

  it('each refusal of a pair reaches Ana with its own public text', async () => {
    const portalId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id, { col: 7, row: 2 });
    const updateTo = (portal: object, more: object = {}) =>
      send(ana, 'portal:update', { ...envelope(live.vharn.id), portalId, portal, ...more });

    expect(await updateTo(towerStairs({ a: { ...end, col: 30 } }))).toEqual(
      refusal('OUT_OF_SCENE', 'It does not fit the scene there'),
    );
    expect(await updateTo(towerStairs({ b: end }))).toEqual(
      refusal('PORTAL_ENDS_OVERLAP', 'The two ends of a portal cannot share cells'),
    );
    expect(await updateTo(towerStairs({ a: { ...end, imageAssetId: MISSING_ID } }))).toEqual(
      refusal('ASSET_NOT_FOUND', 'Image not found'),
    );
    expect(await updateTo(TRAPDOOR, { expect: TRAPDOOR })).toEqual(
      refusal('STALE_UNDO', 'Someone changed it after the action being undone'),
    );
    expect(await cross(ana, live.vharn, portalId, [lyraId])).toEqual(
      refusal('NOT_ON_PORTAL', 'Every token must stand on the same end of the portal'),
    );
  });

  it('the 21st pair of a grid without a plan ceiling is PORTAL_LIMIT', async () => {
    const scene = await new ScenesDao(live.connection.db).findActiveOf(live.vharn.id);
    const portals = new PortalsDao(live.connection.db);
    for (let count = 0; count < 20; count += 1) {
      const id = crypto.randomUUID();
      await portals.insert(towerStairsPo({ id, sceneId: scene?.id ?? '' }));
    }

    const ack = await send(ana, 'portal:create', {
      ...{ ...envelope(live.vharn.id), portal: TRAPDOOR, hidden: false },
    });

    expect(ack).toEqual(refusal('PORTAL_LIMIT', 'This scene has too many portals'));
    expect(await portalsSeen(ana, live.vharn)).toHaveLength(20);
  });
});
