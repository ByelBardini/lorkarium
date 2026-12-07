import { aliasedTable, and, asc, count, eq, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '../../database/transaction';
import {
  customDice,
  customDieFaceAssets,
  customDieSymbols,
  type CustomDiePo,
  type CustomDieSymbolPo,
} from './custom-dice.po';

/** What creating a die writes; the table comes apart, from the route. */
export type CustomDieWrite = Readonly<Pick<CustomDiePo, 'code' | 'name' | 'shape' | 'faces'>>;

/** What editing a die may change: the code and the shape are fixed after creation. */
export type CustomDieChanges = Readonly<Partial<Pick<CustomDiePo, 'name' | 'faces'>>>;

/** A symbol written whole (created or replaced). */
export type CustomDieSymbolWrite = Readonly<
  Pick<CustomDieSymbolPo, 'name' | 'color' | 'cancelsSymbolId'>
>;

const rankedDie = aliasedTable(customDice, 'ranked_die');

/** The custom dice and the symbol list of a table, and the face images each die holds. Every
 *  read and write but `setFaceAssets` (called with a die already checked) filters by the table. */
export class CustomDiceDao {
  constructor(private readonly db: DatabaseExecutor) {}

  /** Example: `await dice.insertDie(vharnId, { code: 'F', name: 'Fate', shape: 'd6', faces })` */
  async insertDie(campaignId: string, write: CustomDieWrite): Promise<CustomDiePo> {
    const [saved] = await this.db
      .insert(customDice)
      .values({ ...write, campaignId })
      .returning();
    if (!saved) throw new Error(`No custom die inserted for code ${write.code} in ${campaignId}`);
    return saved;
  }

  /** The dice of the table, oldest first by `(created_at, id)`: the order the plan ranks them.
   *
   *  Example: `await dice.listOf(vharnId)` */
  async listOf(campaignId: string): Promise<CustomDiePo[]> {
    return this.db
      .select()
      .from(customDice)
      .where(eq(customDice.campaignId, campaignId))
      .orderBy(asc(customDice.createdAt), asc(customDice.id));
  }

  /** Renames and/or replaces the faces; `undefined` when the die is not of this table.
   *
   *  Example: `await dice.updateDie(vharnId, fateId, { name: 'Fudge' })` */
  async updateDie(
    campaignId: string,
    dieId: string,
    changes: CustomDieChanges,
  ): Promise<CustomDiePo | undefined> {
    const [saved] = await this.db
      .update(customDice)
      .set({ ...changes, updatedAt: sql`now()` })
      .where(this.oneDie(campaignId, dieId))
      .returning();
    return saved;
  }

  /** `false` when the die is not of this table; its face image rows go by the cascade.
   *
   *  Example: `await dice.deleteDie(vharnId, fateId) // true` */
  async deleteDie(campaignId: string, dieId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(customDice)
      .where(this.oneDie(campaignId, dieId))
      .returning({ id: customDice.id });
    return deleted.length > 0;
  }

  /** How many dice the table has, what its owner's plan counts (`customDice`).
   *
   *  Example: `await dice.countOf(vharnId) // 3` */
  async countOf(campaignId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(customDice)
      .where(eq(customDice.campaignId, campaignId));
    return row?.total ?? 0;
  }

  /** How many dice of the table were born before this one, by `(created_at, id)`: what the
   *  owner's plan ranks it by (`PlanLimitsBo.requireEditable`). A die of another table counts 0.
   *
   *  Example: `await dice.rankOf(vharnId, fateId) // 0: the oldest die` */
  async rankOf(campaignId: string, dieId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(customDice)
      .innerJoin(rankedDie, and(eq(rankedDie.campaignId, campaignId), eq(rankedDie.id, dieId)))
      .where(
        and(
          eq(customDice.campaignId, campaignId),
          sql`(${customDice.createdAt}, ${customDice.id}) < (${rankedDie.createdAt}, ${rankedDie.id})`,
        ),
      );
    return row?.total ?? 0;
  }

  /** Replaces the images the die's faces show with `assetIds` (repeats count once): the foreign
   *  key that keeps the sweep from deleting them. Call it in the transaction that saved the die.
   *
   *  Example: `await dice.setFaceAssets(fateId, [plusImageId, minusImageId])` */
  async setFaceAssets(dieId: string, assetIds: readonly string[]): Promise<void> {
    await this.db.delete(customDieFaceAssets).where(eq(customDieFaceAssets.customDieId, dieId));
    const unique = [...new Set(assetIds)];
    if (unique.length === 0) return;
    await this.db
      .insert(customDieFaceAssets)
      .values(unique.map((assetId) => ({ customDieId: dieId, assetId })));
  }

  /** The names of the dice of the table with a face that gives the symbol, in any option.
   *
   *  Example: `await dice.diceUsingSymbol(vharnId, sucessoId) // ['Lork d8']` */
  async diceUsingSymbol(campaignId: string, symbolId: string): Promise<string[]> {
    const giving = JSON.stringify([{ options: [{ symbols: [{ symbolId }] }] }]);
    const rows = await this.db
      .select({ name: customDice.name })
      .from(customDice)
      .where(
        and(eq(customDice.campaignId, campaignId), sql`${customDice.faces} @> ${giving}::jsonb`),
      )
      .orderBy(asc(customDice.createdAt), asc(customDice.id));
    return rows.map((row) => row.name);
  }

  /** The symbol list of the table, oldest first.
   *
   *  Example: `await dice.symbolsOf(vharnId)` */
  async symbolsOf(campaignId: string): Promise<CustomDieSymbolPo[]> {
    return this.db
      .select()
      .from(customDieSymbols)
      .where(eq(customDieSymbols.campaignId, campaignId))
      .orderBy(asc(customDieSymbols.createdAt), asc(customDieSymbols.id));
  }

  /** Example: `await dice.insertSymbol(vharnId, { name: 'Sucesso', color: 'gold', cancelsSymbolId: null })` */
  async insertSymbol(campaignId: string, write: CustomDieSymbolWrite): Promise<CustomDieSymbolPo> {
    const [saved] = await this.db
      .insert(customDieSymbols)
      .values({ ...write, campaignId })
      .returning();
    if (!saved) throw new Error(`No symbol inserted for name ${write.name} in ${campaignId}`);
    return saved;
  }

  /** Replaces the symbol whole; `undefined` when it is not of this table.
   *
   *  Example: `await dice.updateSymbol(vharnId, falhaId, { name: 'Falha', color: 'rose', cancelsSymbolId: null })` */
  async updateSymbol(
    campaignId: string,
    symbolId: string,
    write: CustomDieSymbolWrite,
  ): Promise<CustomDieSymbolPo | undefined> {
    const [saved] = await this.db
      .update(customDieSymbols)
      .set(write)
      .where(this.oneSymbol(campaignId, symbolId))
      .returning();
    return saved;
  }

  /** `false` when the symbol is not of this table; the one that cancelled it loses the pair.
   *
   *  Example: `await dice.deleteSymbol(vharnId, falhaId) // true` */
  async deleteSymbol(campaignId: string, symbolId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(customDieSymbols)
      .where(this.oneSymbol(campaignId, symbolId))
      .returning({ id: customDieSymbols.id });
    return deleted.length > 0;
  }

  private oneDie(campaignId: string, dieId: string): SQL | undefined {
    return and(eq(customDice.campaignId, campaignId), eq(customDice.id, dieId));
  }

  private oneSymbol(campaignId: string, symbolId: string): SQL | undefined {
    return and(eq(customDieSymbols.campaignId, campaignId), eq(customDieSymbols.id, symbolId));
  }
}
