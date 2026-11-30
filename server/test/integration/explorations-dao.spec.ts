import { exploredMapOf, mapWithRuns, runsOfMap } from '@lorkarium/game-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseConnection } from '../../src/database/database';
import { runInTransaction } from '../../src/database/transaction';
import { UsersDao } from '../../src/modules/auth/users.dao';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import { ExplorationsDao } from '../../src/modules/explorations/explorations.dao';
import { toExplorationPo } from '../../src/modules/explorations/explorations.mapper';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { newUserPo } from '../support/auth-factories';
import { newCampaignPo } from '../support/campaigns-factories';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

describe('ExplorationsDao on Postgres', () => {
  let connection: DatabaseConnection;
  let dao: ExplorationsDao;
  let vharnId: string;
  let quelmId: string;
  let biaId: string;
  let dudaId: string;
  let torreId: string;
  let criptaId: string;

  beforeAll(async () => {
    connection = await openTestDatabase();
    dao = new ExplorationsDao(connection.db);
  });

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    const users = new UsersDao(connection.db);
    const ownerId = (await users.insert(newUserPo())).id;
    biaId = (await users.insert(newUserPo({ email: 'bia@mesa.com', name: 'Bia' }))).id;
    dudaId = (await users.insert(newUserPo({ email: 'duda@mesa.com', name: 'Duda' }))).id;
    const campaigns = new CampaignsDao(connection.db);
    vharnId = (await campaigns.insert(newCampaignPo({ ownerId }))).id;
    const quelm = newCampaignPo({ ownerId, name: 'Quelm', joinCode: 'QELM2345' });
    quelmId = (await campaigns.insert(quelm)).id;
    const scenes = new ScenesDao(connection.db);
    torreId = (await scenes.insert({ campaignId: vharnId, widthCells: 2, heightCells: 1 })).id;
    criptaId = (await scenes.insert({ campaignId: vharnId, widthCells: 2, heightCells: 1 })).id;
  });

  afterAll(() => connection.close());

  function rowOf(sceneId: string, userId: string, runs: [number, number, number][]) {
    return toExplorationPo(sceneId, userId, mapWithRuns(exploredMapOf(2, 1), runs));
  }

  it('saves the bits as bytea and reads them back as the same map', async () => {
    const saved = rowOf(torreId, biaId, [
      [0, 0, 3],
      [3, 5, 2],
    ]);

    await dao.upsert(saved);
    const [read] = await dao.listOfScene(vharnId, torreId);

    expect(read).toMatchObject({ sceneId: torreId, userId: biaId, width: 8, height: 4 });
    expect(read?.bits).toBeInstanceOf(Uint8Array);
    expect(runsOfMap({ width: 8, height: 4, bits: read?.bits ?? new Uint8Array() })).toEqual([
      [0, 0, 3],
      [3, 5, 2],
    ]);
  });

  it('upsert overwrites the row of the same grid and player', async () => {
    await dao.upsert(rowOf(torreId, biaId, [[0, 0, 1]]));

    await dao.upsert(rowOf(torreId, biaId, [[1, 0, 8]]));

    const rows = await dao.listOfScene(vharnId, torreId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.bits).toEqual(rowOf(torreId, biaId, [[1, 0, 8]]).bits);
  });

  it('findForUpdate inserts the empty row when missing and keeps a saved one', async () => {
    await dao.upsert(rowOf(torreId, biaId, [[0, 0, 2]]));

    const [kept, created] = await runInTransaction(connection.db, async (tx) => {
      const locking = new ExplorationsDao(tx);
      return [
        await locking.findForUpdate(rowOf(torreId, biaId, [])),
        await locking.findForUpdate(rowOf(torreId, dudaId, [])),
      ];
    });

    expect(kept?.bits).toEqual(rowOf(torreId, biaId, [[0, 0, 2]]).bits);
    expect(created).toMatchObject({ sceneId: torreId, userId: dudaId, width: 8, height: 4 });
    expect(await dao.listOfScene(vharnId, torreId)).toHaveLength(2);
  });

  it('deleteOfScene with a player erases only that player on that grid', async () => {
    await dao.upsert(rowOf(torreId, biaId, [[0, 0, 1]]));
    await dao.upsert(rowOf(torreId, dudaId, [[0, 0, 1]]));
    await dao.upsert(rowOf(criptaId, biaId, [[0, 0, 1]]));

    expect(await dao.deleteOfScene(torreId, biaId)).toBe(1);

    expect((await dao.listOfScene(vharnId, torreId)).map(({ userId }) => userId)).toEqual([dudaId]);
    expect(await dao.listOfScene(vharnId, criptaId)).toHaveLength(1);
  });

  it('deleteOfScene with null erases every player of the grid and no other grid', async () => {
    await dao.upsert(rowOf(torreId, biaId, [[0, 0, 1]]));
    await dao.upsert(rowOf(torreId, dudaId, [[0, 0, 1]]));
    await dao.upsert(rowOf(criptaId, biaId, [[0, 0, 1]]));

    expect(await dao.deleteOfScene(torreId, null)).toBe(2);

    expect(await dao.listOfScene(vharnId, torreId)).toEqual([]);
    expect(await dao.listOfScene(vharnId, criptaId)).toHaveLength(1);
  });

  it('listOfScene under another table reads nothing of the grid', async () => {
    await dao.upsert(rowOf(torreId, biaId, [[0, 0, 1]]));

    expect(await dao.listOfScene(quelmId, torreId)).toEqual([]);
  });
});
