import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseConnection } from '../../src/database/database';
import { UsersDao } from '../../src/modules/auth/users.dao';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { TokensDao, type NewTokenRow } from '../../src/modules/tokens/tokens.dao';
import { tokens as tokensTable } from '../../src/modules/tokens/tokens.po';
import { newUserPo } from '../support/auth-factories';
import { newCampaignPo } from '../support/campaigns-factories';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

describe('TokensDao: the stack order of a token on Postgres', () => {
  let connection: DatabaseConnection;
  let tokens: TokensDao;
  let vharnId: string;
  let vharnScene: string;

  beforeAll(async () => {
    connection = await openTestDatabase();
    tokens = new TokensDao(connection.db);
  });

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    const anaId = (await new UsersDao(connection.db).insert(newUserPo())).id;
    vharnId = (await new CampaignsDao(connection.db).insert(newCampaignPo({ ownerId: anaId }))).id;
    vharnScene = (await new ScenesDao(connection.db).insert({ campaignId: vharnId })).id;
  });

  afterAll(() => connection.close());

  function tokenNamed(name: string): NewTokenRow {
    const box = { width: 1, height: 1, col: 3, row: 4 };
    const token = { sceneId: vharnScene, name, initials: 'XX', side: 'ally' as const, ...box };
    return { token, bars: [], controllerIds: [] };
  }

  async function bottomToTop(sceneId: string): Promise<string[]> {
    const rows = await tokens.listOfScene(sceneId);
    return rows
      .sort((one, other) => one.token.stackOrder - other.token.stackOrder)
      .map(({ token }) => token.name);
  }

  async function stackAt(name: string, stackOrder: number): Promise<void> {
    await connection.db
      .update(tokensTable)
      .set({ stackOrder })
      .where(and(eq(tokensTable.sceneId, vharnScene), eq(tokensTable.name, name)));
  }

  it('a token created after another gets a greater stackOrder', async () => {
    const first = await tokens.insert(tokenNamed('Lyra'));
    const second = await tokens.insert(tokenNamed('Bram'));

    expect(second.token.stackOrder).toBeGreaterThan(first.token.stackOrder);
  });

  it('a pasted batch is stacked in the order sent, above what was there', async () => {
    await tokens.insert(tokenNamed('Statue'));

    await tokens.insertMany(['Lobo', 'Bram', 'Lyra'].map(tokenNamed));

    expect(await bottomToTop(vharnScene)).toEqual(['Statue', 'Lobo', 'Bram', 'Lyra']);
  });

  it('copyScene (Duplicate of the library) keeps the relative stack order', async () => {
    for (const name of ['Lyra', 'Bram', 'Lobo', 'Sombra']) await tokens.insert(tokenNamed(name));
    // Written from the top down: neither the creation nor the physical order matches the stack.
    await stackAt('Bram', 104);
    await stackAt('Sombra', 103);
    await stackAt('Lyra', 102);
    await stackAt('Lobo', 101);
    const copy = (await new ScenesDao(connection.db).insert({ campaignId: vharnId })).id;

    await tokens.copyScene(vharnScene, copy);

    expect(await bottomToTop(copy)).toEqual(['Lobo', 'Lyra', 'Sombra', 'Bram']);
  });
});
