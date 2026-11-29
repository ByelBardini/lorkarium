import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseConnection } from '../../src/database/database';
import { runInTransaction } from '../../src/database/transaction';
import { AssetsDao } from '../../src/modules/assets/assets.dao';
import { assets } from '../../src/modules/assets/assets.po';
import { UsersDao } from '../../src/modules/auth/users.dao';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import { CharactersDao } from '../../src/modules/characters/characters.dao';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { TokensDao, type NewTokenRow, type TokenRow } from '../../src/modules/tokens/tokens.dao';
import { tokenBarPhases, type TokenFormInputPo } from '../../src/modules/tokens/tokens.po';
import { newAssetPo } from '../support/assets-factories';
import { newUserPo } from '../support/auth-factories';
import { newCampaignPo } from '../support/campaigns-factories';
import { CountingQueryLog } from '../support/query-count';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const FIELDS = { name: 'Dragão', initials: 'DR', side: 'enemy', width: 1, height: 1 } as const;

describe('the bar phases on Postgres', () => {
  let connection: DatabaseConnection;
  let tokens: TokensDao;
  let sceneId: string;
  let quelmSceneId: string;
  let vharnId: string;
  let hurt: string;
  let rage: string;
  const queries = new CountingQueryLog();

  beforeAll(async () => {
    connection = await openTestDatabase({ queryLog: queries });
    tokens = new TokensDao(connection.db);
  });

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    const anaId = (await new UsersDao(connection.db).insert(newUserPo())).id;
    const campaigns = new CampaignsDao(connection.db);
    vharnId = (await campaigns.insert(newCampaignPo({ ownerId: anaId }))).id;
    const quelm = newCampaignPo({ ownerId: anaId, name: 'Quelm', joinCode: 'QELM2345' });
    const quelmId = (await campaigns.insert(quelm)).id;
    const scenes = new ScenesDao(connection.db);
    sceneId = (await scenes.insert({ campaignId: vharnId })).id;
    quelmSceneId = (await scenes.insert({ campaignId: quelmId })).id;
    const assetsDao = new AssetsDao(connection.db);
    hurt = (await assetsDao.insert(newAssetPo({ campaignId: vharnId }))).id;
    rage = (await assetsDao.insert(newAssetPo({ campaignId: vharnId }))).id;
  });

  afterAll(() => connection.close());

  function dragon(overrides: Partial<NewTokenRow> = {}): NewTokenRow {
    const token = { sceneId, ...FIELDS, col: 3, row: 4 };
    return { token, bars: [], controllerIds: [], ...overrides };
  }

  function wolfForm(phases: TokenFormInputPo['phases'] = []): TokenFormInputPo {
    const look = { imageAssetId: null, width: 1, height: 1, frame: 'round' as const };
    const framing = { framingX: null, framingY: null, framingZoom: null };
    return { id: crypto.randomUUID(), name: 'Lobo', ...look, ...framing, phases };
  }

  function phasesOf(...pairs: (readonly [number, string | null])[]): TokenFormInputPo['phases'] {
    return pairs.map(([upTo, imageAssetId]) => ({ upTo, imageAssetId }));
  }

  async function reread(tokenId: string, inScene = sceneId): Promise<TokenRow | undefined> {
    return tokens.findInScene(inScene, tokenId);
  }

  it('insert saves the token phases and the form phases, read highest threshold first', async () => {
    const barPhases = phasesOf([20, rage], [50, hurt]);
    const forms = [wolfForm(phasesOf([30, hurt]))];

    const saved = await tokens.insert(dragon({ barPhases, forms }));

    const found = await reread(saved.token.id);
    expect(found?.barPhases).toEqual(phasesOf([50, hurt], [20, rage]));
    expect(found?.forms[0]?.phases).toEqual(phasesOf([30, hurt]));
  });

  it('reading a token with phases costs the same queries as one without', async () => {
    const plain = await tokens.insert(dragon());
    const phased = await tokens.insert(
      dragon({ barPhases: phasesOf([50, hurt]), forms: [wolfForm(phasesOf([30, rage]))] }),
    );
    queries.reset();
    await reread(plain.token.id);
    const without = queries.count;
    queries.reset();

    await reread(phased.token.id);

    expect(queries.count).toBe(without);
  });

  it('a pasted batch with phases is still 2 statements', async () => {
    queries.reset();

    await tokens.insertMany([dragon({ barPhases: phasesOf([50, hurt]) }), dragon()]);

    expect(queries.count).toBe(2);
  });

  it('update replaces the token phases and keeps them when absent', async () => {
    const saved = await tokens.insert(dragon({ barPhases: phasesOf([50, hurt]) }));
    const base = { fields: FIELDS, bars: [], controllerIds: [] };

    await tokens.update(saved.token.id, { ...base, barPhases: phasesOf([25, rage]) });
    expect((await reread(saved.token.id))?.barPhases).toEqual(phasesOf([25, rage]));

    await tokens.update(saved.token.id, base);
    expect((await reread(saved.token.id))?.barPhases).toEqual(phasesOf([25, rage]));
  });

  it('replacing the forms rewrites the phases of each form', async () => {
    const saved = await tokens.insert(dragon({ forms: [wolfForm(phasesOf([30, hurt]))] }));
    const wolf = saved.forms[0];
    if (!wolf) throw new Error('the dragon has no wolf');
    const base = { fields: FIELDS, bars: [], controllerIds: [] };

    await tokens.update(saved.token.id, {
      ...base,
      forms: [{ ...wolf, phases: phasesOf([10, rage]) }],
    });

    expect((await reread(saved.token.id))?.forms[0]?.phases).toEqual(phasesOf([10, rage]));
  });

  it('copyScene copies the token phases and the phases of each copied form', async () => {
    const saved = await tokens.insert(
      dragon({ barPhases: phasesOf([50, hurt]), forms: [wolfForm(phasesOf([30, rage]))] }),
    );
    const copySceneId = (await new ScenesDao(connection.db).insert({ campaignId: vharnId })).id;

    const ids = await runInTransaction(connection.db, (tx) =>
      new TokensDao(tx).copyScene(sceneId, copySceneId),
    );

    const copy = await reread(ids.get(saved.token.id) ?? '', copySceneId);
    expect(copy?.barPhases).toEqual(phasesOf([50, hurt]));
    expect(copy?.forms[0]?.phases).toEqual(phasesOf([30, rage]));
    expect((await reread(saved.token.id))?.forms[0]?.phases).toEqual(phasesOf([30, rage]));
  });

  it('deleting the token takes its phases and those of its forms (cascade)', async () => {
    const saved = await tokens.insert(
      dragon({ barPhases: phasesOf([50, hurt]), forms: [wolfForm(phasesOf([30, rage]))] }),
    );

    await tokens.delete(saved.token.id);

    expect(await connection.db.select().from(tokenBarPhases)).toEqual([]);
  });

  it('a deleted image leaves the phase with no image (the usual art)', async () => {
    const saved = await tokens.insert(dragon({ barPhases: phasesOf([50, hurt]) }));

    await connection.db.delete(assets).where(eq(assets.id, hurt));

    expect((await reread(saved.token.id))?.barPhases).toEqual(phasesOf([50, null]));
  });

  it('a phase above 100% is refused by the CHECK', async () => {
    const saved = await tokens.insert(dragon());
    const row = { tokenId: saved.token.id, upTo: 101, imageAssetId: hurt };

    await expect(connection.db.insert(tokenBarPhases).values(row)).rejects.toMatchObject({
      cause: { code: CHECK_VIOLATION },
    });
  });

  it('a phase with two holders is refused by the CHECK', async () => {
    const saved = await tokens.insert(dragon({ forms: [wolfForm()] }));
    const formId = saved.forms[0]?.id;
    const row = { tokenId: saved.token.id, formId, upTo: 50, imageAssetId: hurt };

    await expect(connection.db.insert(tokenBarPhases).values(row)).rejects.toMatchObject({
      cause: { code: CHECK_VIOLATION },
    });
  });

  it('the same threshold twice on one holder is refused', async () => {
    const saved = await tokens.insert(dragon({ barPhases: phasesOf([50, hurt]) }));
    const row = { tokenId: saved.token.id, upTo: 50, imageAssetId: rage };

    await expect(connection.db.insert(tokenBarPhases).values(row)).rejects.toMatchObject({
      cause: { code: UNIQUE_VIOLATION },
    });
  });

  it('a token of Vharn is not found through the grid of Quelm, phases and all', async () => {
    const saved = await tokens.insert(dragon({ barPhases: phasesOf([50, hurt]) }));

    expect(await reread(saved.token.id, quelmSceneId)).toBeUndefined();
  });

  it('a character keeps its phases and the phases of its forms', async () => {
    const characters = new CharactersDao(connection.db);
    const character = {
      campaignId: vharnId,
      userId: null,
      name: 'Lyra',
      initials: 'LY',
      side: 'ally' as const,
    };
    const lyra = await runInTransaction(connection.db, (tx) =>
      new CharactersDao(tx).insert({ character, bars: [], controllerIds: [] }),
    );
    const characterId = lyra.character.id;

    await runInTransaction(connection.db, async (tx) => {
      const dao = new CharactersDao(tx);
      await dao.replaceBarPhases(characterId, phasesOf([40, hurt]));
      await dao.replaceForms(characterId, [wolfForm(phasesOf([15, rage]))]);
    });

    const found = await characters.findInCampaign(vharnId, characterId);
    expect(found?.barPhases).toEqual(phasesOf([40, hurt]));
    expect(found?.forms[0]?.phases).toEqual(phasesOf([15, rage]));
  });
});
