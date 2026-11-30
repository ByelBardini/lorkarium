import { librarySceneDto } from '@lorkarium/contracts';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { gridAck, newGrid } from '../support/grids';
import { envelope, eventPayload, send, synced } from '../support/live-table';
import { recordEventsOf } from '../support/realtime-client';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const GRID = {
  widthCells: 20,
  heightCells: 12,
  cellDistance: 1.5,
  cellUnit: 'm',
  gridVisible: true,
  gridOpacity: 30,
};

function configureOn(table: Table, rememberExplored?: boolean, sceneId?: string): object {
  return {
    ...envelope(table.id),
    ...GRID,
    ...(rememberExplored === undefined ? {} : { rememberExplored }),
    ...(sceneId ? { sceneId } : {}),
  };
}

describe('remember what was seen, on the scene over Socket.IO', () => {
  const live = useTokenTable();
  // Not about plans: the owners of Vharn and Quelm keep no ceiling of grids.
  beforeEach(async () => {
    await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
    await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
  });

  async function explorationsOf(sceneId: string): Promise<number> {
    const query = sql`SELECT count(*)::int AS n FROM scene_explorations WHERE scene_id = ${sceneId}`;
    const result = await live.connection.db.execute<{ n: number }>(query);
    return result.rows[0]?.n ?? -1;
  }

  it('a scene that was just created remembers what was seen', async () => {
    const bia = await live.atTable(live.bia, live.vharn);

    expect((await synced(bia, live.vharn)).scene.rememberExplored).toBe(true);
  });

  it('Ana turning it off reaches Bia in scene:updated, and the next snapshot keeps it off', async () => {
    const bia = recordEventsOf(await live.atTable(live.bia, live.vharn));
    const ana = await live.atTable(live.ana, live.vharn);

    expect(await send(ana, 'scene:configure', configureOn(live.vharn, false))).toEqual({
      ok: true,
      version: 1,
    });
    expect(await eventPayload(bia, 'scene:updated')).toMatchObject({
      version: 1,
      scene: { rememberExplored: false },
    });
    await send(ana, 'scene:configure', configureOn(live.vharn));
    await live.restart();
    const again = await live.atTable(live.bia, live.vharn);
    expect((await synced(again, live.vharn)).scene.rememberExplored).toBe(false);
  });

  it('Bia cannot turn it off: FORBIDDEN and the scene keeps remembering', async () => {
    const bia = await live.atTable(live.bia, live.vharn);

    const ack = await send(bia, 'scene:configure', configureOn(live.vharn, false));

    expect(ack).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect((await synced(bia, live.vharn)).scene.rememberExplored).toBe(true);
  });

  it('a grid of Quelm configured from Vharn is SCENE_NOT_FOUND and keeps remembering', async () => {
    const quelmGrid = await newGrid(live, live.caio, live.quelm, 'Torre da Quelm');
    const ana = await live.atTable(live.ana, live.vharn);

    const ack = await send(ana, 'scene:configure', configureOn(live.vharn, false, quelmGrid));

    expect(ack).toMatchObject({ ok: false, error: { code: 'SCENE_NOT_FOUND' } });
    const caio = await live.atTable(live.caio, live.quelm);
    expect(await gridAck(caio, 'board:sync', live.quelm, quelmGrid)).toMatchObject({
      state: { scene: { rememberExplored: true } },
    });
  });

  it('Duplicar copies the choice, and the copy is born without what was explored', async () => {
    const ana = await live.atTable(live.ana, live.vharn);
    await send(ana, 'scene:configure', configureOn(live.vharn, false));
    const groupId = (await synced(ana, live.vharn)).scene.id;
    await live.connection.db.execute(
      sql`INSERT INTO scene_explorations (scene_id, user_id, width, height, bits)
          VALUES (${groupId}, ${live.bia.id}, 4, 4, ${Buffer.alloc(2, 0xff)})`,
    );
    const url = `/api/campaigns/${live.vharn.id}/scenes/${groupId}/copies`;

    const copy = librarySceneDto.parse((await live.http(live.ana, { method: 'POST', url })).json());

    expect(await gridAck(ana, 'board:sync', live.vharn, copy.id)).toMatchObject({
      state: { scene: { rememberExplored: false } },
    });
    expect(await explorationsOf(copy.id)).toBe(0);
  });

  it('deleting a grid deletes what each player explored on it', async () => {
    const torre = await newGrid(live, live.ana, live.vharn, 'Torre');
    const other = await newGrid(live, live.ana, live.vharn, 'Porão');
    for (const sceneId of [torre, other]) {
      await live.connection.db.execute(
        sql`INSERT INTO scene_explorations (scene_id, user_id, width, height, bits)
            VALUES (${sceneId}, ${live.bia.id}, 80, 48, ${Buffer.alloc(480, 0xff)})`,
      );
    }

    const url = `/api/campaigns/${live.vharn.id}/scenes/${torre}`;
    expect((await live.http(live.ana, { method: 'DELETE', url })).statusCode).toBe(204);

    expect(await explorationsOf(torre)).toBe(0);
    expect(await explorationsOf(other)).toBe(1);
  });

  it('deleting the account deletes what it explored', async () => {
    const torre = await newGrid(live, live.ana, live.vharn, 'Torre');
    await live.connection.db.execute(
      sql`INSERT INTO scene_explorations (scene_id, user_id, width, height, bits)
          VALUES (${torre}, ${live.bia.id}, 4, 4, ${Buffer.alloc(2)})`,
    );

    await live.connection.db.execute(sql`DELETE FROM users WHERE id = ${live.bia.id}`);

    expect(await explorationsOf(torre)).toBe(0);
  });
});
