import type { CustomDieFaceDto } from '@lorkarium/contracts';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseConnection } from '../../src/database/database';
import { AssetReferencesDao } from '../../src/modules/assets/asset-references.dao';
import { AssetsDao } from '../../src/modules/assets/assets.dao';
import { UsersDao } from '../../src/modules/auth/users.dao';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import {
  CustomDiceDao,
  type CustomDieWrite,
  type CustomDieSymbolWrite,
} from '../../src/modules/custom-dice/custom-dice.dao';
import {
  customDice,
  customDieFaceAssets,
  customDieSymbols,
} from '../../src/modules/custom-dice/custom-dice.po';
import { newAssetPo } from '../support/assets-factories';
import { newUserPo } from '../support/auth-factories';
import { newCampaignPo } from '../support/campaigns-factories';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const AN_HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000);

const fateFaces = (): CustomDieFaceDto[] =>
  [1, 1, 0, 0, -1, -1].map((value) => ({
    label: value > 0 ? '+' : value < 0 ? '-' : '',
    imageAssetId: null,
    options: value === 0 ? [] : [{ symbols: [], value }],
  }));

const fate = (overrides: Partial<CustomDieWrite> = {}): CustomDieWrite => ({
  code: 'F',
  name: 'Fate',
  shape: 'd6',
  faces: fateFaces(),
  ...overrides,
});

const symbol = (overrides: Partial<CustomDieSymbolWrite> = {}): CustomDieSymbolWrite => ({
  name: 'Sucesso',
  color: 'gold',
  cancelsSymbolId: null,
  ...overrides,
});

// A Lork d8 whose single face gives `symbolId` twice.
const lorkWith = (symbolId: string, code = 'L8'): CustomDieWrite => ({
  code,
  name: `Lork ${code}`,
  shape: 'd8',
  faces: Array.from({ length: 8 }, (_, at) => ({
    label: '',
    imageAssetId: null,
    options: at === 0 ? [{ symbols: [{ symbolId, count: 2 }], value: null }] : [],
  })),
});

async function errorCodeOf(pending: Promise<unknown>): Promise<string | undefined> {
  const failure: unknown = await pending.then(
    () => undefined,
    (error: unknown) => error,
  );
  const cause = (failure as { cause?: { code?: string } } | undefined)?.cause;
  return cause?.code;
}

describe('CustomDiceDao on Postgres', () => {
  let connection: DatabaseConnection;
  let dice: CustomDiceDao;
  let vharnId: string;
  let quelmId: string;

  beforeAll(async () => {
    connection = await openTestDatabase();
    dice = new CustomDiceDao(connection.db);
  });

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    const ownerId = (await new UsersDao(connection.db).insert(newUserPo())).id;
    const campaigns = new CampaignsDao(connection.db);
    vharnId = (await campaigns.insert(newCampaignPo({ ownerId }))).id;
    quelmId = (
      await campaigns.insert(newCampaignPo({ ownerId, name: 'Quelm', joinCode: 'QELM2345' }))
    ).id;
  });

  afterAll(() => connection.close());

  async function bornAt(dieId: string, at: string): Promise<void> {
    await connection.db
      .update(customDice)
      .set({ createdAt: new Date(at) })
      .where(eq(customDice.id, dieId));
  }

  async function faceAssetIdsOf(dieId: string): Promise<string[]> {
    const rows = await connection.db
      .select({ assetId: customDieFaceAssets.assetId })
      .from(customDieFaceAssets)
      .where(eq(customDieFaceAssets.customDieId, dieId));
    return rows.map((row) => row.assetId).sort();
  }

  async function dieFaceAsset(campaignId: string, createdAt = AN_HOUR_AGO): Promise<string> {
    const asset = newAssetPo({ campaignId, purpose: 'die_face', width: 128, height: 128 });
    return (await new AssetsDao(connection.db).insert({ ...asset, createdAt })).id;
  }

  describe('dice', () => {
    it('a die inserted is listed with its code, shape and faces as saved', async () => {
      const saved = await dice.insertDie(vharnId, fate());

      const [listed] = await dice.listOf(vharnId);

      expect(listed).toMatchObject({
        id: saved.id,
        campaignId: vharnId,
        code: 'F',
        name: 'Fate',
        shape: 'd6',
        faces: fateFaces(),
      });
    });

    it('the dice are listed oldest first, by (created_at, id)', async () => {
      const lork = await dice.insertDie(vharnId, fate({ code: 'L', name: 'Lork' }));
      const fudge = await dice.insertDie(vharnId, fate());
      await bornAt(lork.id, '2026-12-02T10:00:00Z');
      await bornAt(fudge.id, '2026-12-01T10:00:00Z');

      const listed = await dice.listOf(vharnId);

      expect(listed.map((die) => die.code)).toEqual(['F', 'L']);
    });

    it('a code repeated in another case in the same table breaks the unique index', async () => {
      await dice.insertDie(vharnId, fate({ code: 'Lk' }));

      const repeated = dice.insertDie(vharnId, fate({ code: 'LK', name: 'Outro' }));

      expect(await errorCodeOf(repeated)).toBe(UNIQUE_VIOLATION);
    });

    it('the same code is free in another table', async () => {
      await dice.insertDie(vharnId, fate());

      await expect(dice.insertDie(quelmId, fate())).resolves.toMatchObject({ code: 'F' });
    });

    it('a shape outside the six polyhedra (d100) is refused by the CHECK', async () => {
      const d100 = fate({ shape: 'd100' as CustomDieWrite['shape'] });

      expect(await errorCodeOf(dice.insertDie(vharnId, d100))).toBe(CHECK_VIOLATION);
    });

    it('updateDie renames and replaces the faces of a die of the table', async () => {
      const saved = await dice.insertDie(vharnId, fate());
      const blank = fateFaces().map((face) => ({ ...face, options: [] }));

      const updated = await dice.updateDie(vharnId, saved.id, { name: 'Fudge', faces: blank });

      expect(updated).toMatchObject({ id: saved.id, code: 'F', name: 'Fudge', faces: blank });
      expect(updated?.updatedAt.getTime()).toBeGreaterThanOrEqual(saved.updatedAt.getTime());
    });

    it('updateDie with only a name keeps the faces', async () => {
      const saved = await dice.insertDie(vharnId, fate());

      const updated = await dice.updateDie(vharnId, saved.id, { name: 'Fudge' });

      expect(updated).toMatchObject({ name: 'Fudge', faces: fateFaces() });
    });

    it('table B neither sees nor changes a die of table A', async () => {
      const saved = await dice.insertDie(vharnId, fate());

      expect(await dice.listOf(quelmId)).toEqual([]);
      expect(await dice.updateDie(quelmId, saved.id, { name: 'Roubado' })).toBeUndefined();
      expect(await dice.deleteDie(quelmId, saved.id)).toBe(false);
      expect((await dice.listOf(vharnId)).map((die) => die.name)).toEqual(['Fate']);
    });

    it('deleteDie removes the die of the table and its face images rows', async () => {
      const saved = await dice.insertDie(vharnId, fate());
      await dice.setFaceAssets(saved.id, [await dieFaceAsset(vharnId)]);

      expect(await dice.deleteDie(vharnId, saved.id)).toBe(true);
      expect(await dice.listOf(vharnId)).toEqual([]);
      expect(await faceAssetIdsOf(saved.id)).toEqual([]);
    });

    it('deleteDie of a die that is gone answers false', async () => {
      expect(await dice.deleteDie(vharnId, crypto.randomUUID())).toBe(false);
    });
  });

  describe('count and rank', () => {
    it('countOf counts only the dice of the table', async () => {
      await dice.insertDie(vharnId, fate());
      await dice.insertDie(vharnId, fate({ code: 'L' }));
      await dice.insertDie(quelmId, fate());

      expect(await dice.countOf(vharnId)).toBe(2);
      expect(await dice.countOf(quelmId)).toBe(1);
    });

    it('rankOf counts the dice of the table born before it, by (created_at, id)', async () => {
      const first = await dice.insertDie(vharnId, fate({ code: 'A' }));
      const second = await dice.insertDie(vharnId, fate({ code: 'B' }));
      const third = await dice.insertDie(vharnId, fate({ code: 'C' }));
      await dice.insertDie(quelmId, fate({ code: 'Z' }));
      await bornAt(first.id, '2026-12-03T10:00:00Z');
      await bornAt(second.id, '2026-12-01T10:00:00Z');
      await bornAt(third.id, '2026-12-02T10:00:00Z');

      expect(await dice.rankOf(vharnId, second.id)).toBe(0);
      expect(await dice.rankOf(vharnId, third.id)).toBe(1);
      expect(await dice.rankOf(vharnId, first.id)).toBe(2);
    });

    it('rankOf of a die of another table counts 0, even with older dice in this one', async () => {
      const older = await dice.insertDie(vharnId, fate({ code: 'A' }));
      const other = await dice.insertDie(quelmId, fate({ code: 'B' }));
      await bornAt(older.id, '2026-12-01T10:00:00Z');

      expect(await dice.rankOf(vharnId, other.id)).toBe(0);
    });
  });

  describe('face images', () => {
    it('setFaceAssets swaps the set of the die for the ids given', async () => {
      const saved = await dice.insertDie(vharnId, fate());
      const [plus, minus, blank] = [
        await dieFaceAsset(vharnId),
        await dieFaceAsset(vharnId),
        await dieFaceAsset(vharnId),
      ];
      await dice.setFaceAssets(saved.id, [plus, minus]);

      await dice.setFaceAssets(saved.id, [minus, blank, minus]);

      expect(await faceAssetIdsOf(saved.id)).toEqual([minus, blank].sort());
    });

    it('setFaceAssets with no ids clears the set', async () => {
      const saved = await dice.insertDie(vharnId, fate());
      await dice.setFaceAssets(saved.id, [await dieFaceAsset(vharnId)]);

      await dice.setFaceAssets(saved.id, []);

      expect(await faceAssetIdsOf(saved.id)).toEqual([]);
    });

    it('a die face image in use is not loose; one nothing uses is', async () => {
      const saved = await dice.insertDie(vharnId, fate());
      const used = await dieFaceAsset(vharnId);
      const loose = await dieFaceAsset(vharnId);
      await dice.setFaceAssets(saved.id, [used]);

      const rows = await new AssetReferencesDao(connection.db).unreferencedOlderThan(
        new Date(),
        10,
      );

      expect(rows.map((row) => row.id)).toEqual([loose]);
    });
  });

  describe('symbols', () => {
    it('a symbol inserted is listed with its color and the one it cancels', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      const falha = await dice.insertSymbol(
        vharnId,
        symbol({ name: 'Falha', color: 'violet', cancelsSymbolId: sucesso.id }),
      );

      const listed = await dice.symbolsOf(vharnId);

      expect(
        listed.map(({ id, name, color, cancelsSymbolId }) => [id, name, color, cancelsSymbolId]),
      ).toEqual([
        [sucesso.id, 'Sucesso', 'gold', null],
        [falha.id, 'Falha', 'violet', sucesso.id],
      ]);
    });

    it('a name repeated in another case in the same table breaks the unique index', async () => {
      await dice.insertSymbol(vharnId, symbol());

      const repeated = dice.insertSymbol(vharnId, symbol({ name: 'SUCESSO' }));

      expect(await errorCodeOf(repeated)).toBe(UNIQUE_VIOLATION);
    });

    it('a color outside the palette and not #rrggbb is refused by the CHECK', async () => {
      const odd = dice.insertSymbol(
        vharnId,
        symbol({ color: 'chartreuse' as CustomDieSymbolWrite['color'] }),
      );

      expect(await errorCodeOf(odd)).toBe(CHECK_VIOLATION);
    });

    it('updateSymbol replaces the symbol of the table; of another table answers undefined', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      const change = symbol({ name: 'Triunfo', color: '#a1b2c3' });

      expect(await dice.updateSymbol(quelmId, sucesso.id, change)).toBeUndefined();
      expect(await dice.updateSymbol(vharnId, sucesso.id, change)).toMatchObject({
        id: sucesso.id,
        name: 'Triunfo',
        color: '#a1b2c3',
        cancelsSymbolId: null,
      });
    });

    it('deleteSymbol removes it from its table only, and the pair that cancelled it loses the link', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      const falha = await dice.insertSymbol(
        vharnId,
        symbol({ name: 'Falha', cancelsSymbolId: sucesso.id }),
      );

      expect(await dice.deleteSymbol(quelmId, sucesso.id)).toBe(false);
      expect(await dice.deleteSymbol(vharnId, sucesso.id)).toBe(true);
      expect(await dice.symbolsOf(vharnId)).toEqual([
        expect.objectContaining({ id: falha.id, cancelsSymbolId: null }),
      ]);
    });

    it('table B does not see the symbols of table A', async () => {
      await dice.insertSymbol(vharnId, symbol());

      expect(await dice.symbolsOf(quelmId)).toEqual([]);
    });

    it('diceUsingSymbol names the dice of the table whose faces give the symbol', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      const falha = await dice.insertSymbol(vharnId, symbol({ name: 'Falha' }));
      await dice.insertDie(vharnId, lorkWith(sucesso.id, 'L8'));
      await dice.insertDie(vharnId, lorkWith(falha.id, 'L6'));
      await dice.insertDie(vharnId, fate());

      expect(await dice.diceUsingSymbol(vharnId, sucesso.id)).toEqual(['Lork L8']);
    });

    it('diceUsingSymbol finds the symbol in the second option of a mixed face', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      const mixed = lorkWith(sucesso.id);
      const [first, ...rest] = mixed.faces;
      const faces = [
        { label: '', imageAssetId: null, options: [{ symbols: [], value: 1 }, ...first!.options] },
        ...rest,
      ];
      await dice.insertDie(vharnId, { ...mixed, faces });

      expect(await dice.diceUsingSymbol(vharnId, sucesso.id)).toEqual(['Lork L8']);
    });

    it('diceUsingSymbol does not look into the dice of another table', async () => {
      const sucesso = await dice.insertSymbol(vharnId, symbol());
      await dice.insertDie(quelmId, lorkWith(sucesso.id));

      expect(await dice.diceUsingSymbol(vharnId, sucesso.id)).toEqual([]);
      expect(await dice.diceUsingSymbol(quelmId, sucesso.id)).toEqual(['Lork L8']);
    });
  });

  it('deleting the table takes its dice, symbols and face image rows with it', async () => {
    const saved = await dice.insertDie(vharnId, fate());
    await dice.insertSymbol(vharnId, symbol());
    await dice.setFaceAssets(saved.id, [await dieFaceAsset(vharnId)]);

    await connection.db.execute(sql`DELETE FROM campaigns WHERE id = ${vharnId}`);

    expect(await connection.db.select().from(customDice)).toEqual([]);
    expect(await connection.db.select().from(customDieSymbols)).toEqual([]);
    expect(await connection.db.select().from(customDieFaceAssets)).toEqual([]);
  });
});
