import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SocketIoBoardPublisher } from '../../src/infrastructure/board-publisher/socket-io-board-publisher';
import { PortalsService } from '../../src/modules/portals/portals.service';
import { attachRealtime } from '../../src/realtime/realtime-server';
import { sceneAudienceRooms, type TableAudience } from '../../src/realtime/rooms';
import { AssetsDaoFake } from '../support/assets-fakes';
import { ANA_ID } from '../support/auth-factories';
import { ClockFake } from '../support/auth-fakes';
import { VHARN_ID, campaignMemberPo } from '../support/campaigns-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../support/campaigns-fakes';
import { silence } from '../support/live-table';
import { TOWER_STAIRS_ID, towerStairs, towerStairsPo } from '../support/portals-factories';
import { PortalTransactionRunnerFake, PortalsDaoFake } from '../support/portals-fakes';
import {
  connectRealtime,
  recordEventsOf,
  type EventRecorder,
  type RealtimeClient,
} from '../support/realtime-client';
import { VHARN_SCENE_ID, scenePo } from '../support/scenes-factories';
import { ScenesDaoFake } from '../support/scenes-fakes';
import { LYRA_ID } from '../support/tokens-factories';

const NOW = new Date('2026-12-22T21:00:00Z');
const AUDIENCES: readonly TableAudience[] = ['master', 'player', 'spectator'];
const ADVANCED = {
  campaignId: VHARN_ID,
  sceneId: VHARN_SCENE_ID,
  version: 5,
  at: NOW.toISOString(),
};
const TRAPDOOR = towerStairs({ name: 'Alçapão', color: 'moss' });

type Received = Readonly<{ name: string; payload: unknown }>;

/** The real service and publisher over real sockets; only the rows are in memory. The session's
 *  token names the audience, so each client sits in the rooms `session:join` would give it. */
describe('the board publisher with portals', () => {
  let app: FastifyInstance;
  let clients: RealtimeClient[];
  let recorders: Record<TableAudience, EventRecorder>;
  let portals: PortalsDaoFake;
  let service: PortalsService;
  let publisher: SocketIoBoardPublisher;

  beforeEach(async () => {
    app = Fastify();
    await app.register(fastifyCookie);
    const clock = new ClockFake(NOW);
    const realtime = attachRealtime(app, {
      authenticate: async (token) => identityOf(token ?? ''),
      sessionCookie: 'lk_session',
      clock,
    });
    realtime.onConnection((socket) => {
      const audience = socket.data.token as TableAudience;
      void socket.join(sceneAudienceRooms(VHARN_ID, VHARN_SCENE_ID, audience, audience));
    });
    const baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });
    clients = await Promise.all(AUDIENCES.map((token) => connectRealtime(baseUrl, { token })));
    const [master, player, spectator] = clients.map(recordEventsOf);
    recorders = { master, player, spectator } as Record<TableAudience, EventRecorder>;

    const scenes = new ScenesDaoFake([scenePo({ version: 4 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    portals = new PortalsDaoFake(scenes.journal);
    publisher = new SocketIoBoardPublisher(realtime.io);
    service = new PortalsService({
      members: new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
        campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      ]),
      transaction: new PortalTransactionRunnerFake(scenes, portals, new AssetsDaoFake()).run,
      publisher,
      clock,
      limit: 20,
    });
  });

  afterEach(async () => {
    for (const client of clients) client.close();
    await app.close();
  });

  function stairsAre(hidden: boolean): void {
    portals.rows.push(towerStairsPo({ hidden }));
  }

  /** Everything each one got, once whatever was sent had time to arrive. */
  async function expectReceived(masters: Received, others: Received): Promise<void> {
    await silence();
    expect(recorders.master.events).toEqual([masters]);
    expect(recorders.player.events).toEqual([others]);
    expect(recorders.spectator.events).toEqual([others]);
  }

  const advanced: Received = { name: 'board:advanced', payload: ADVANCED };
  const withPortal = (name: string, portal: object, hidden: boolean): Received => ({
    name,
    payload: { ...ADVANCED, portal: { ...portal, id: expect.any(String), hidden } },
  });
  const deleted: Received = {
    name: 'portal:deleted',
    payload: { ...ADVANCED, portalId: TOWER_STAIRS_ID },
  };
  const portalId = TOWER_STAIRS_ID;

  it('visible tokens that cross reach everyone as token:teleportedMany', async () => {
    const event = { ...ADVANCED, moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] };

    publisher.tokensTeleported(event, []);

    const teleported = { name: 'token:teleportedMany', payload: event };
    await expectReceived(teleported, teleported);
  });

  it('a hidden token that crosses reaches the master; the rest only get the version', async () => {
    const event = { ...ADVANCED, moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] };

    publisher.tokensTeleported(event, [
      { audience: { kind: 'masters' }, event },
      { audience: { kind: 'rest', controllerIds: [] }, event: null },
    ]);

    await expectReceived({ name: 'token:teleportedMany', payload: event }, advanced);
  });

  it('a visible pair created reaches everyone', async () => {
    await service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: false });

    const created = withPortal('portal:created', TRAPDOOR, false);
    await expectReceived(created, created);
  });

  it('a hidden pair created reaches the master; the rest only get the version', async () => {
    await service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: true });

    await expectReceived(withPortal('portal:created', TRAPDOOR, true), advanced);
  });

  it('a visible pair edited reaches everyone', async () => {
    stairsAre(false);

    await service.update(ANA_ID, VHARN_ID, { portalId, portal: TRAPDOOR });

    const updated = withPortal('portal:updated', TRAPDOOR, false);
    await expectReceived(updated, updated);
  });

  it('a hidden pair edited reaches the master; the rest only get the version', async () => {
    stairsAre(true);

    await service.update(ANA_ID, VHARN_ID, { portalId, portal: TRAPDOOR });

    await expectReceived(withPortal('portal:updated', TRAPDOOR, true), advanced);
  });

  it('hiding a pair updates it for the master and deletes it for the rest', async () => {
    stairsAre(false);

    await service.setHidden(ANA_ID, VHARN_ID, { portalId, hidden: true });

    await expectReceived(withPortal('portal:updated', towerStairs(), true), deleted);
  });

  it('showing a pair updates it for the master and creates it for the rest', async () => {
    stairsAre(true);

    await service.setHidden(ANA_ID, VHARN_ID, { portalId, hidden: false });

    await expectReceived(
      withPortal('portal:updated', towerStairs(), false),
      withPortal('portal:created', towerStairs(), false),
    );
  });

  it('a visible pair deleted is deleted for everyone', async () => {
    stairsAre(false);

    await service.delete(ANA_ID, VHARN_ID, { portalId });

    await expectReceived(deleted, deleted);
  });

  it('a hidden pair deleted is deleted for the master; the rest only get the version', async () => {
    stairsAre(true);

    await service.delete(ANA_ID, VHARN_ID, { portalId });

    await expectReceived(deleted, advanced);
  });
});

function identityOf(audience: string) {
  const user = {
    id: audience,
    username: audience,
    name: audience,
  };
  return { user, sessionId: audience, recheckAt: new Date('2027-01-01T00:00:00Z') } as never;
}
