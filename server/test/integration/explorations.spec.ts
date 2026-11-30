import {
  exploreAckDto,
  fogExplorationResetEventDto,
  fogExploredEventDto,
  type ExploreAckDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { envelope, eventPayload, send, silence, synced } from '../support/live-table';
import type { EventRecorder, RealtimeClient } from '../support/realtime-client';
import { recordEventsOf } from '../support/realtime-client';
import type { SignedInUser } from '../support/sign-in';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();

type Emit = (event: string, payload: object) => Promise<unknown>;

const GRID = {
  widthCells: 20,
  heightCells: 12,
  cellDistance: 1.5,
  cellUnit: 'm',
  gridVisible: true,
  gridOpacity: 30,
};

const BIA_RUNS: Array<[number, number, number]> = [
  [0, 0, 4],
  [1, 0, 4],
];
const CAIO_RUNS: Array<[number, number, number]> = [[10, 8, 6]];

async function fogAck(
  client: RealtimeClient,
  event: 'fog:explore' | 'fog:resetExplored',
  payload: object,
): Promise<ExploreAckDto> {
  const timed = client.timeout(2000);
  const emit = timed.emitWithAck as Emit;
  return exploreAckDto.parse(await emit.call(timed, event, payload));
}

function exploreOn(table: Table, sceneId: string, runs: unknown[]): object {
  return { ...envelope(table.id), sceneId, runs };
}

function eraseOn(table: Table, sceneId: string, userId: string | null): object {
  return { ...envelope(table.id), sceneId, userId };
}

function namesOf(recorder: EventRecorder): string[] {
  return recorder.events.map(({ name }) => name).filter((name) => name.startsWith('fog:'));
}

// The group grid of Vharn with the vision on (it is born `off`, which keeps no memory).
async function darkGroupGrid(ana: RealtimeClient, rememberExplored = true): Promise<string> {
  const configure = { ...envelope(live.vharn.id), ...GRID, vision: 'dark', rememberExplored };
  const ack = await send(ana, 'scene:configure', configure);
  if (!ack.ok) throw new Error(`configure refused with ${ack.error.code}`);
  return (await synced(ana, live.vharn)).scene.id;
}

async function promoteToPlayer(user: SignedInUser, table: Table): Promise<void> {
  await live.joinAsSpectator(user, table);
  const url = `/api/campaigns/${table.id}/members/${user.id}`;
  const response = await live.http(table.master, {
    method: 'PATCH',
    url,
    payload: { role: 'player' },
  });
  if (response.statusCode !== 200) throw new Error(`promotion answered ${response.body}`);
}

describe('fog:explore and fog:resetExplored over Socket.IO', () => {
  let ana: RealtimeClient;
  let bia: RealtimeClient;
  let grid: string;

  beforeEach(async () => {
    ana = await live.atTable(live.ana, live.vharn);
    bia = await live.atTable(live.bia, live.vharn);
    grid = await darkGroupGrid(ana);
  });

  it('Bia explores: the master and the spectator hear her id, and the next sync remembers it', async () => {
    const duda = await live.signUp('Duda');
    await live.joinAsSpectator(duda, live.vharn);
    const anaEvents = recordEventsOf(ana);
    const dudaEvents = recordEventsOf(await live.atTable(duda, live.vharn));

    expect(await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS))).toEqual({
      ok: true,
    });

    const expected = { campaignId: live.vharn.id, sceneId: grid, userId: live.bia.id };
    for (const recorder of [anaEvents, dudaEvents]) {
      const event = fogExploredEventDto.parse(await eventPayload(recorder, 'fog:explored'));
      expect(event).toEqual({ ...expected, runs: BIA_RUNS });
    }
    expect((await synced(ana, live.vharn)).explored).toEqual([
      { userId: live.bia.id, runs: BIA_RUNS },
    ]);
  });

  it('the same strips again are acked and publish nothing', async () => {
    await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));
    await silence();
    const anaEvents = recordEventsOf(ana);

    const ack = await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));

    expect(ack).toEqual({ ok: true });
    await silence();
    expect(namesOf(anaEvents)).toEqual([]);
  });

  it('a payload naming the explorer is INVALID_BODY: who explores comes from the connection', async () => {
    const forged = { ...exploreOn(live.vharn, grid, BIA_RUNS), userId: live.caio.id };

    const ack = await fogAck(bia, 'fog:explore', forged);

    expect(ack).toMatchObject({ ok: false, error: { code: 'INVALID_BODY' } });
    expect((await synced(ana, live.vharn)).explored).toEqual([]);
  });

  it('the master exploring is FORBIDDEN', async () => {
    const ack = await fogAck(ana, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));

    expect(ack).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect((await synced(ana, live.vharn)).explored).toEqual([]);
  });

  it('Bia erasing is FORBIDDEN and her memory stays', async () => {
    await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));

    const ack = await fogAck(bia, 'fog:resetExplored', eraseOn(live.vharn, grid, null));

    expect(ack).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect((await synced(ana, live.vharn)).explored).toHaveLength(1);
  });

  it("the master erases Bia: the grid hears her id, and Caio's memory stays", async () => {
    const caio = await live.atTable(live.caio, live.vharn);
    await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));
    await fogAck(caio, 'fog:explore', exploreOn(live.vharn, grid, CAIO_RUNS));
    const caioEvents = recordEventsOf(caio);

    const ack = await fogAck(ana, 'fog:resetExplored', eraseOn(live.vharn, grid, live.bia.id));

    expect(ack).toEqual({ ok: true });
    const event = await eventPayload(caioEvents, 'fog:explorationReset');
    expect(fogExplorationResetEventDto.parse(event)).toEqual({
      campaignId: live.vharn.id,
      sceneId: grid,
      userId: live.bia.id,
    });
    expect((await synced(ana, live.vharn)).explored).toEqual([
      { userId: live.caio.id, runs: CAIO_RUNS },
    ]);
  });

  it('the master erases everyone: the event carries null and the snapshot remembers nothing', async () => {
    const caio = await live.atTable(live.caio, live.vharn);
    await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));
    await fogAck(caio, 'fog:explore', exploreOn(live.vharn, grid, CAIO_RUNS));
    const biaEvents = recordEventsOf(bia);

    expect(await fogAck(ana, 'fog:resetExplored', eraseOn(live.vharn, grid, null))).toEqual({
      ok: true,
    });

    expect(await eventPayload(biaEvents, 'fog:explorationReset')).toMatchObject({ userId: null });
    expect((await synced(bia, live.vharn)).explored).toEqual([]);
  });

  it('a grid that does not remember is EXPLORATION_OFF and writes nothing', async () => {
    await darkGroupGrid(ana, false);

    const ack = await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));

    expect(ack).toMatchObject({ ok: false, error: { code: 'EXPLORATION_OFF' } });
    await darkGroupGrid(ana, true);
    expect((await synced(ana, live.vharn)).explored).toEqual([]);
  });

  it("Bia at Quelm exploring Vharn's grid is SCENE_NOT_FOUND, and Quelm's snapshot keeps Vharn's memory out", async () => {
    await fogAck(bia, 'fog:explore', exploreOn(live.vharn, grid, BIA_RUNS));
    await promoteToPlayer(live.bia, live.quelm);
    const biaAtQuelm = await live.atTable(live.bia, live.quelm);
    const anaEvents = recordEventsOf(ana);

    const ack = await fogAck(biaAtQuelm, 'fog:explore', exploreOn(live.quelm, grid, CAIO_RUNS));

    expect(ack).toMatchObject({ ok: false, error: { code: 'SCENE_NOT_FOUND' } });
    await silence();
    expect(namesOf(anaEvents)).toEqual([]);
    expect((await synced(biaAtQuelm, live.quelm)).explored).toEqual([]);
    expect((await synced(ana, live.vharn)).explored).toEqual([
      { userId: live.bia.id, runs: BIA_RUNS },
    ]);
  });
});
