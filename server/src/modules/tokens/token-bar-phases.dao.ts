import { eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '../../database/transaction';
import { tokenBarPhases, type BarPhasePo } from './tokens.po';

/** Who holds a list of phases: a free token, a character or a form. */
export type PhaseHolderPo =
  Readonly<{ tokenId: string }> | Readonly<{ characterId: string }> | Readonly<{ formId: string }>;

/** A list of phases with its holder, as written. */
export type HeldPhasesPo = Readonly<{ holder: PhaseHolderPo; phases: readonly BarPhasePo[] }>;

type PhaseRowPo = typeof tokenBarPhases.$inferInsert;

/** The phases whose `column` is `outer`, highest threshold first, as one json array (`[]` for
 *  none): raw SQL, read inside the select of the holder, so the phases cost no statement.
 *
 *  Example: `phasesJsonSql('token_id', '"tokens"."id"')` */
export function phasesJsonSql(
  column: 'token_id' | 'character_id' | 'form_id',
  outer: string,
): string {
  return `coalesce((select json_agg(json_build_object('upTo', p.up_to, 'imageAssetId', p.image_asset_id) order by p.up_to desc) from token_bar_phases AS p where p.${column} = ${outer}), '[]'::json)`;
}

/** The phases of the selected free token (its own art), as one json column. */
export const PHASES_OF_TOKEN = sql<
  BarPhasePo[]
>`${sql.raw(phasesJsonSql('token_id', '"tokens"."id"'))}`;

/** The phases of the selected character (its tokens' own art), as one json column. */
export const PHASES_OF_CHARACTER = sql<BarPhasePo[]>`${sql.raw(
  phasesJsonSql('character_id', '"characters"."id"'),
)}`;

/** The rows of the given lists, ready to insert.
 *
 *  Example: `phaseRowsOf([{ holder: { tokenId }, phases }])` */
export function phaseRowsOf(lists: readonly HeldPhasesPo[]): PhaseRowPo[] {
  return lists.flatMap(({ holder, phases }) =>
    phases.map(({ upTo, imageAssetId }) => ({ ...holder, upTo, imageAssetId })),
  );
}

/** The phases of tokens, characters and forms. Several statements: run it on the `tx` DAO. */
export class TokenBarPhasesDao {
  constructor(private readonly db: DatabaseExecutor) {}

  /** Replaces the phases of each holder with its list (an empty list clears it). */
  async replace(lists: readonly HeldPhasesPo[]): Promise<void> {
    if (lists.length === 0) return;
    await this.db.delete(tokenBarPhases).where(holdersWhere(lists.map(({ holder }) => holder)));
    const rows = phaseRowsOf(lists);
    if (rows.length > 0) await this.db.insert(tokenBarPhases).values(rows);
  }

  /** Copies the phases of each `old_id` token of the map to its `new_id`, and those of its forms
   *  to the copy of each form (matched by position): run after the forms are copied. */
  async copyBy(map: SQL, mapName: SQL): Promise<void> {
    await this.db.execute(sql`INSERT INTO token_bar_phases (token_id, up_to, image_asset_id)
      SELECT ${mapName}.new_id, p.up_to, p.image_asset_id
      FROM token_bar_phases AS p JOIN ${map} ON p.token_id = ${mapName}.old_id`);
    await this.db.execute(sql`INSERT INTO token_bar_phases (form_id, up_to, image_asset_id)
      SELECT new_form.id, p.up_to, p.image_asset_id
      FROM ${map}
      JOIN token_forms AS old_form ON old_form.token_id = ${mapName}.old_id
      JOIN token_forms AS new_form ON new_form.token_id = ${mapName}.new_id AND new_form.position = old_form.position
      JOIN token_bar_phases AS p ON p.form_id = old_form.id`);
  }
}

type HolderKey = 'tokenId' | 'characterId' | 'formId';

function idsOf(holders: readonly PhaseHolderPo[], key: HolderKey): string[] {
  return holders.flatMap((holder) => {
    const id = (holder as Partial<Record<HolderKey, string>>)[key];
    return id === undefined ? [] : [id];
  });
}

function holdersWhere(holders: readonly PhaseHolderPo[]): SQL {
  const parts = [
    idsIn(tokenBarPhases.tokenId, idsOf(holders, 'tokenId')),
    idsIn(tokenBarPhases.characterId, idsOf(holders, 'characterId')),
    idsIn(tokenBarPhases.formId, idsOf(holders, 'formId')),
  ].filter((part): part is SQL => part !== null);
  return sql.join(parts, sql` OR `);
}

type HolderColumn =
  typeof tokenBarPhases.tokenId | typeof tokenBarPhases.characterId | typeof tokenBarPhases.formId;

function idsIn(column: HolderColumn, ids: readonly string[]): SQL | null {
  if (ids.length === 0) return null;
  return ids.length === 1 ? eq(column, ids[0] ?? '') : inArray(column, [...ids]);
}
