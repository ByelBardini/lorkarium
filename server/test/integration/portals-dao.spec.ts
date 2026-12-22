import { randomUUID } from 'node:crypto';
import { PLAN_LIMITS } from '@lorkarium/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseConnection } from '../../src/database/database';
import { AssetsDao } from '../../src/modules/assets/assets.dao';
import { assets } from '../../src/modules/assets/assets.po';
import { UsersDao } from '../../src/modules/auth/users.dao';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import { PlanLimitsBo } from '../../src/modules/plans/plan-limits.bo';
import { PortalsDao } from '../../src/modules/portals/portals.dao';
import {
  portals as portalsTable,
  type NewPortalPo,
  type PortalContentPo,
} from '../../src/modules/portals/portals.po';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { scenes } from '../../src/modules/scenes/scenes.po';
import { newAssetPo } from '../support/assets-factories';
import { newUserPo } from '../support/auth-factories';
import { newCampaignPo } from '../support/campaigns-factories';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

const CHECK_VIOLATION = '23514';

// 2×1 at (3, 4) and 1×3 at (12, 7): every number differs, so a swapped column shows.
const TOWER_STAIRS: PortalContentPo = {
  name: 'Escada da torre',
  color: 'violet',
  aCol: 3,
  aRow: 4,
  aWidth: 2,
  aHeight: 1,
  aImageAssetId: null,
  bCol: 12,
  bRow: 7,
  bWidth: 1,
  bHeight: 3,
  bImageAssetId: null,
};
const TRAPDOOR: PortalContentPo = {
  name: null,
  color: '#336699',
  aCol: 0,
  aRow: 1,
  aWidth: 10,
  aHeight: 9,
  aImageAssetId: null,
  bCol: 20,
  bRow: 21,
  bWidth: 8,
  bHeight: 6,
  bImageAssetId: null,
};

describe('PortalsDao on Postgres', () => {
  let connection: DatabaseConnection;
  let portals: PortalsDao;
  let campaignId: string;
  let sceneId: string;
  let cryptId: string;
  let quelmSceneId: string;

  beforeAll(async () => {
    connection = await openTestDatabase();
    portals = new PortalsDao(connection.db);
  });

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    const anaId = (await new UsersDao(connection.db).insert(newUserPo())).id;
    const campaigns = new CampaignsDao(connection.db);
    campaignId = (await campaigns.insert(newCampaignPo({ ownerId: anaId }))).id;
    const quelm = await campaigns.insert(
      newCampaignPo({ ownerId: anaId, name: 'Quelm', joinCode: 'QELM2345' }),
    );
    const scenesDao = new ScenesDao(connection.db);
    sceneId = (await scenesDao.insert({ campaignId })).id;
    cryptId = (await scenesDao.insert({ campaignId })).id;
    quelmSceneId = (await scenesDao.insert({ campaignId: quelm.id })).id;
  });

  afterAll(() => connection.close());

  function stairs(overrides: Partial<NewPortalPo> = {}): NewPortalPo {
    return { sceneId, ...TOWER_STAIRS, ...overrides };
  }

  async function portalImage(): Promise<string> {
    const image = newAssetPo({ campaignId, purpose: 'portal', width: 512, height: 512 });
    return (await new AssetsDao(connection.db).insert(image)).id;
  }

  async function namesOf(scene: string): Promise<(string | null)[]> {
    return (await portals.listOfScene(scene)).map(({ name }) => name);
  }

  it('a pair is read back with both ends and their images, visible unless told otherwise', async () => {
    const aImageAssetId = await portalImage();
    const bImageAssetId = await portalImage();

    const saved = await portals.insert(stairs({ aImageAssetId, bImageAssetId }));

    expect(await portals.listOfScene(sceneId)).toEqual([
      {
        ...TOWER_STAIRS,
        id: saved.id,
        sceneId,
        hidden: false,
        aImageAssetId,
        bImageAssetId,
        createdAt: saved.createdAt,
      },
    ]);
  });

  it('a pair born hidden, unnamed and in a custom color stays so', async () => {
    await portals.insert({ sceneId, ...TRAPDOOR, hidden: true });

    expect(await portals.listOfScene(sceneId)).toEqual([
      expect.objectContaining({ ...TRAPDOOR, hidden: true }),
    ]);
  });

  it('listOfScene goes by created_at and a tie goes by id', async () => {
    const early = new Date('2026-12-01T10:00:00Z');
    const late = new Date('2026-12-01T11:00:00Z');
    const [low, high] = [randomUUID(), randomUUID()].sort();
    await connection.db.insert(portalsTable).values([
      { ...stairs({ name: 'late' }), createdAt: late },
      { ...stairs({ name: 'tie high' }), id: high, createdAt: early },
      { ...stairs({ name: 'tie low' }), id: low, createdAt: early },
    ]);

    expect(await namesOf(sceneId)).toEqual(['tie low', 'tie high', 'late']);
  });

  it('findInScene ranks a pair by how many of its grid were born before it, from 0', async () => {
    await portals.insert(stairs({ sceneId: cryptId }));
    const first = await portals.insert(stairs());
    const second = await portals.insert({ sceneId, ...TRAPDOOR });

    expect(await portals.findInScene(sceneId, first.id)).toEqual({ ...first, rank: 0 });
    expect(await portals.findInScene(sceneId, second.id)).toEqual({ ...second, rank: 1 });
  });

  it('pairs born at the same instant are ranked by id, the order of listOfScene', async () => {
    const createdAt = new Date('2026-12-01T10:00:00Z');
    const [low = '', high = ''] = [randomUUID(), randomUUID()].sort();
    await connection.db.insert(portalsTable).values([
      { ...stairs(), id: high, createdAt },
      { ...stairs(), id: low, createdAt },
    ]);

    expect((await portals.findInScene(sceneId, low))?.rank).toBe(0);
    expect((await portals.findInScene(sceneId, high))?.rank).toBe(1);
  });

  it('on Narrador the 5th pair of the grid is editable and the 6th is read only', async () => {
    const ids: string[] = [];
    for (let at = 0; at < 6; at++) ids.push((await portals.insert(stairs())).id);

    const readOnly = [];
    for (const id of ids) {
      const rank = (await portals.findInScene(sceneId, id))?.rank ?? -1;
      readOnly.push(PlanLimitsBo.isReadOnly('portals', rank, PLAN_LIMITS.narrador));
    }

    expect(readOnly).toEqual([false, false, false, false, false, true]);
  });

  it('sceneRankOf counts the grids of the same table born before, from 0', async () => {
    expect(await portals.sceneRankOf(sceneId)).toBe(0);
    expect(await portals.sceneRankOf(cryptId)).toBe(1);
    expect(await portals.sceneRankOf(quelmSceneId)).toBe(0);
  });

  it('countOfScene counts only the pairs of the grid', async () => {
    await portals.insert(stairs());
    await portals.insert(stairs());
    await portals.insert(stairs({ sceneId: cryptId }));

    expect(await portals.countOfScene(sceneId)).toBe(2);
    expect(await portals.countOfScene(quelmSceneId)).toBe(0);
  });

  it('update replaces the whole content and keeps the grid and hidden', async () => {
    const saved = await portals.insert(stairs({ hidden: true }));
    const other = await portals.insert(stairs());

    const updated = await portals.update(sceneId, saved.id, TRAPDOOR);

    expect(updated).toEqual({ ...saved, ...TRAPDOOR });
    expect(await portals.listOfScene(sceneId)).toEqual([updated, other]);
  });

  it('setHidden changes only hidden, both ways', async () => {
    const saved = await portals.insert(stairs());
    const other = await portals.insert(stairs());

    expect(await portals.setHidden(sceneId, saved.id, true)).toEqual({ ...saved, hidden: true });
    expect(await portals.listOfScene(sceneId)).toEqual([{ ...saved, hidden: true }, other]);
    expect(await portals.setHidden(sceneId, saved.id, false)).toEqual(saved);
  });

  it('delete removes only the given pair and says it was there', async () => {
    const saved = await portals.insert(stairs());
    const other = await portals.insert(stairs());

    expect(await portals.delete(sceneId, saved.id)).toBe(true);

    expect(await portals.listOfScene(sceneId)).toEqual([other]);
    expect(await portals.delete(sceneId, saved.id)).toBe(false);
  });

  it.each([
    ['another grid of the table', () => cryptId],
    ['a grid of another table', () => quelmSceneId],
  ])('a pair of %s is not found, changed, hidden nor deleted', async (_where, elsewhere) => {
    const theirs = await portals.insert(stairs({ sceneId: elsewhere() }));

    expect(await portals.listOfScene(sceneId)).toEqual([]);
    expect(await portals.findInScene(sceneId, theirs.id)).toBeNull();
    expect(await portals.update(sceneId, theirs.id, TRAPDOOR)).toBeNull();
    expect(await portals.setHidden(sceneId, theirs.id, true)).toBeNull();
    expect(await portals.delete(sceneId, theirs.id)).toBe(false);

    expect(await portals.listOfScene(elsewhere())).toEqual([theirs]);
  });

  it('copyScene copies every pair in order with new ids, and the source keeps its own', async () => {
    const image = await portalImage();
    const first = await portals.insert(stairs({ hidden: true, aImageAssetId: image }));
    const second = await portals.insert({ sceneId, ...TRAPDOOR, bImageAssetId: image });

    await portals.copyScene(sceneId, cryptId);

    const copies = await portals.listOfScene(cryptId);
    expect(copies).toEqual([
      { ...first, id: expect.any(String), sceneId: cryptId, createdAt: expect.any(Date) },
      { ...second, id: expect.any(String), sceneId: cryptId, createdAt: expect.any(Date) },
    ]);
    expect(new Set([first.id, second.id, ...copies.map(({ id }) => id)]).size).toBe(4);
    expect(await portals.listOfScene(sceneId)).toEqual([first, second]);
  });

  it('copyScene of a grid without pairs leaves the target as it was', async () => {
    await portals.insert(stairs({ sceneId: quelmSceneId }));
    const kept = await portals.insert(stairs({ sceneId: cryptId }));

    await portals.copyScene(sceneId, cryptId);

    expect(await portals.listOfScene(cryptId)).toEqual([kept]);
  });

  it('deleting the grid deletes its pairs and no other', async () => {
    await portals.insert(stairs());
    await portals.insert(stairs({ sceneId: cryptId, name: 'Cripta' }));

    await connection.db.delete(scenes).where(eq(scenes.id, sceneId));

    const left = await connection.db.select().from(portalsTable);
    expect(left.map(({ name }) => name)).toEqual(['Cripta']);
  });

  it('deleting an image leaves the pair with that end bare', async () => {
    const aImageAssetId = await portalImage();
    const bImageAssetId = await portalImage();
    await portals.insert(stairs({ aImageAssetId, bImageAssetId }));

    await connection.db.delete(assets).where(eq(assets.id, aImageAssetId));

    expect(await portals.listOfScene(sceneId)).toEqual([
      expect.objectContaining({ aImageAssetId: null, bImageAssetId }),
    ]);
  });

  it.each(
    (['aWidth', 'aHeight', 'bWidth', 'bHeight'] as const).flatMap((side) => [
      [side, 0] as const,
      [side, 11] as const,
    ]),
  )('the CHECK refuses %s = %i', async (side, cells) => {
    await expect(
      connection.db.insert(portalsTable).values(stairs({ [side]: cells })),
    ).rejects.toMatchObject({ cause: { code: CHECK_VIOLATION, constraint: 'portals_sides' } });
  });

  it('the CHECK refuses a color out of the palette that is not #rrggbb', async () => {
    const red = stairs({ color: 'red' as NewPortalPo['color'] });

    await expect(connection.db.insert(portalsTable).values(red)).rejects.toMatchObject({
      cause: { code: CHECK_VIOLATION, constraint: 'portals_color_value' },
    });
  });
});
