import { and, asc, count, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';
import { copyRowsSql, uuidArray } from '../../database/copy-rows';
import { hiddenByFolderSql } from '../../database/hidden-by-folder-sql';
import type { DatabaseExecutor } from '../../database/transaction';
import { updateManySql, type UpdatedColumn } from '../../database/update-many';
import { campaigns } from '../campaigns/campaigns.po';
import { CharactersDao } from '../characters/characters.dao';
import { scenes, type ScenePo } from '../scenes/scenes.po';
import { IS_GROUP_GRID, gridOfCampaign } from '../scenes/scenes.dao';
import { composedTokenRow } from './linked-token';
import {
  FORMS_OF_TOKEN,
  TokenFormsDao,
  formKeptByLook,
  formKeptIfSameSize,
} from './token-forms.dao';
import { TokenHangingDao, savedRowOf } from './token-hanging.dao';
import { PHASES_OF_TOKEN, TokenBarPhasesDao } from './token-bar-phases.dao';
import {
  PATROL_OF_TOKEN,
  TokenPatrolsDao,
  patrolPoOf,
  type TokenPatrolWrites,
} from './token-patrols.dao';
import type { TokenPatrolPo } from './token-patrols.po';
import {
  tokenBars,
  tokens,
  type BarPhasePo,
  type NewTokenPo,
  type TokenFormInputPo,
  type TokenFormPo,
  type TokenBarInputPo,
  type TokenBarPo,
  type BarValuesWritePo,
  type TokenFieldsPo,
  type TokenLayerPo,
  type TokenStylePo,
  type TokenPo,
} from './tokens.po';

/** A token with what hangs on it: bars by position, who controls it, its forms by position and
 *  its patrol (`null` = none). */
export type TokenRow = Readonly<{
  token: TokenPo;
  bars: readonly TokenBarPo[];
  controllerIds: readonly string[];
  forms: readonly TokenFormPo[];
  /** The phases of the main bar while it shows no form (a linked one: its character's). */
  barPhases: readonly BarPhasePo[];
  patrol: TokenPatrolPo | null;
}>;

/** `activeFormIndex` is the position of the form it shows (a paste carries it), `null` = none. */
export type NewTokenRow = Readonly<{
  token: NewTokenPo;
  bars: readonly TokenBarInputPo[];
  controllerIds: readonly string[];
  forms?: readonly TokenFormInputPo[];
  activeFormIndex?: number | null;
  barPhases?: readonly BarPhasePo[];
}>;

/** Where one token of a group lands. */
export type TokenMovePo = Readonly<{ tokenId: string; col: number; row: number }>;

/** Where one token of a group lands in the pile. */
export type TokenStackPo = Readonly<{ tokenId: string; stackOrder: number }>;

/** Where one token of a group looks. */
export type TokenFacingPo = Readonly<{ tokenId: string; facing: number }>;
export type TokenBoxPo = Readonly<{
  tokenId: string;
  col: number;
  row: number;
  width: number;
  height: number;
}>;

/** `forms` replaces the list (absent keeps it); `fields.activeFormId` must name a form the token
 *  keeps (an id it already had, see `TokenFormsDao.replace`) or be `null`. */
export type TokenUpdatePo = Readonly<{
  fields: TokenFieldsPo;
  bars: readonly TokenBarInputPo[];
  controllerIds: readonly string[];
  forms?: readonly TokenFormInputPo[];
  /** The phases of the main bar replaced as a list; absent keeps them. */
  barPhases?: readonly BarPhasePo[];
}>;

/** What a drag preview checks of one token: where it may go and who controls it. */
export type DragTokenPo = Readonly<{
  token: Pick<TokenPo, 'id' | 'layer' | 'width' | 'height' | 'hidden'>;
  controllerIds: readonly string[];
}>;

/** A token of a scene, who controls it (a linked one, its character's controllers) and the
 *  character it wears, if any (which holds its conditions). */
export type TokenControlPo = Readonly<{
  tokenId: string;
  controllerIds: string[];
  characterId: string | null;
  hidden: boolean;
}>;

/** A token as the stacking command reads it: its box and layer, who controls it (a linked one,
 *  its character's controllers) and the patrol it walks. */
export type StackTokenPo = Readonly<{
  token: TokenPo;
  controllerIds: readonly string[];
  patrol: TokenPatrolPo | null;
}>;

/** A hidden token of a scene as the veil needs it: who sees it, where its light shines from and
 *  the patrol it walks (its light walks along). */
export type HiddenTokenPo = Readonly<{
  token: TokenPo;
  controllerIds: readonly string[];
  patrol: TokenPatrolPo | null;
}>;

/** The active scene of a campaign (size and version) and the asked tokens found on it. */
export type DragGroupPo = Readonly<{
  scene: Pick<ScenePo, 'id' | 'widthCells' | 'heightCells' | 'version' | 'visibility'> &
    Readonly<{ isActive: boolean; hiddenByFolder: boolean }>;
  tokens: readonly DragTokenPo[];
}>;

// The pairs (old_id, new_id) of a copy, joined by every table that hangs on a token.
const COPY_MAP = sql.raw('copy_map');

/** Tokens of a scene. Writes spanning tables (insert, update) must run on a DAO built with a `tx`. */
export class TokensDao {
  private readonly forms: TokenFormsDao;
  private readonly phases: TokenBarPhasesDao;
  private readonly hanging: TokenHangingDao;
  private readonly characters: CharactersDao;
  /** The patrols of the scene's tokens (`token-patrols.dao.ts`), on the same executor. */
  readonly patrols: TokenPatrolWrites;
  private readonly patrolCopies: TokenPatrolsDao;

  constructor(private readonly db: DatabaseExecutor) {
    this.patrolCopies = new TokenPatrolsDao(db);
    this.patrols = this.patrolCopies;
    this.forms = new TokenFormsDao(db);
    this.phases = new TokenBarPhasesDao(db);
    this.hanging = new TokenHangingDao(db);
    this.characters = new CharactersDao(db);
  }

  /** Two statements (see `insertMany`): run it on the `tx` DAO. */
  async insert(row: NewTokenRow): Promise<TokenRow> {
    const [saved] = await this.insertMany([row]);
    if (!saved) throw new Error(`insert into tokens returned no row for ${row.token.name}`);
    return saved;
  }

  /** The whole batch in two statements, whatever its size: the tokens, then their bars,
   *  controllers, forms and shown forms together. The ids are made here, so each row is matched
   *  by id and the result keeps the order sent. Run it on the `tx` DAO. */
  async insertMany(rows: readonly NewTokenRow[]): Promise<TokenRow[]> {
    if (rows.length === 0) return [];
    const withIds = rows.map((row) => ({
      ...row,
      token: { ...row.token, id: crypto.randomUUID() },
    }));
    const inserted = await this.db
      .insert(tokens)
      .values(withIds.map(({ token }) => token))
      .returning();
    const byId = new Map(inserted.map((token) => [token.id, token]));
    const saved = withIds.map((row) => savedRowOf(row, byId.get(row.token.id)));
    await this.hanging.writeBatch(saved);
    return saved;
  }

  /** Copies every token of `fromSceneId` into `toSceneId` with new ids, and what hangs on each:
   *  bars, controllers, forms (the shown one pointed at its copy), conditions (out of any
   *  combat: `appliedRound` null) and patrols (paused). The combat and the main token choices stay behind. Runs several statements: call it on the `tx` DAO.
   *  Returns the id of each copy by the id of its original. */
  async copyScene(fromSceneId: string, toSceneId: string): Promise<ReadonlyMap<string, string>> {
    const pairs = await this.db
      .select({ oldId: tokens.id, newId: sql<string>`gen_random_uuid()` })
      .from(tokens)
      .where(eq(tokens.sceneId, fromSceneId))
      .orderBy(asc(tokens.createdAt), asc(tokens.id));
    if (pairs.length === 0) return new Map();
    const oldIds = uuidArray(pairs.map(({ oldId }) => oldId));
    const newIds = uuidArray(pairs.map(({ newId }) => newId));
    const map = sql`unnest(${oldIds}, ${newIds}) AS ${COPY_MAP}(old_id, new_id)`;
    await this.copyTokensBy(map, toSceneId);
    await this.hanging.copyBy(map, COPY_MAP);
    await this.forms.copyBy(map, COPY_MAP);
    await this.phases.copyBy(map, COPY_MAP);
    await this.patrolCopies.copyBy(map, COPY_MAP);
    return new Map(pairs.map(({ oldId, newId }) => [oldId, newId]));
  }

  async listOfScene(sceneId: string): Promise<TokenRow[]> {
    const found = await this.db
      .select()
      .from(tokens)
      .where(eq(tokens.sceneId, sceneId))
      .orderBy(asc(tokens.createdAt), asc(tokens.id));
    return this.rowsOf(found);
  }

  /** The token only if it is in `sceneId`: an id from another table finds nothing (§2.6). */
  async findInScene(sceneId: string, tokenId: string): Promise<TokenRow | undefined> {
    const [token] = await this.db
      .select()
      .from(tokens)
      .where(and(eq(tokens.sceneId, sceneId), eq(tokens.id, tokenId)));
    return token && this.rowOf(token);
  }

  /** How many tokens the scene has (the ceiling of a create or paste). */
  async countOfScene(sceneId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(tokens)
      .where(eq(tokens.sceneId, sceneId));
    return row?.total ?? 0;
  }

  /** How many tokens of the scene block sight, the hidden ones too (a hidden one blocks again as
   *  soon as it is shown): the ceiling of turning one on. */
  async countBlockersOfScene(sceneId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(tokens)
      .where(and(eq(tokens.sceneId, sceneId), eq(tokens.blocksSight, true)));
    return row?.total ?? 0;
  }

  /** The asked tokens that are in `sceneId`, in one query; ids from elsewhere are skipped. */
  async findManyInScene(sceneId: string, tokenIds: readonly string[]): Promise<TokenRow[]> {
    if (tokenIds.length === 0) return [];
    const found = await this.db
      .select()
      .from(tokens)
      .where(and(eq(tokens.sceneId, sceneId), inArray(tokens.id, [...tokenIds])));
    return this.rowsOf(found);
  }

  /** The drag preview in **one** query and no transaction: the active scene of `campaignId` and
   *  the asked tokens on it with their controllers; ids from elsewhere are skipped (§2.6).
   *  `undefined` only for a campaign without a scene. */
  async findDragGroup(
    campaignId: string,
    sceneId: string | undefined,
    tokenIds: readonly string[],
  ): Promise<DragGroupPo | undefined> {
    const found = await this.db
      .select(DRAG_COLUMNS)
      .from(scenes)
      .innerJoin(campaigns, eq(campaigns.id, scenes.campaignId))
      .leftJoin(tokens, and(eq(tokens.sceneId, scenes.id), inArray(tokens.id, [...tokenIds])))
      .where(gridOfCampaign(campaignId, sceneId));
    const [first] = found;
    if (!first) return undefined;
    return { scene: first.scene, tokens: found.flatMap(dragTokenOf) };
  }

  /** Who controls each token of the scene (a linked one, by its character), in one query and
   *  without the bars nor the token columns: what a combat command checks. */
  async controlOfScene(sceneId: string): Promise<TokenControlPo[]> {
    return this.db
      .select({
        tokenId: tokens.id,
        controllerIds: HOLDER_CONTROLLER_IDS,
        characterId: tokens.characterId,
        hidden: tokens.hidden,
      })
      .from(tokens)
      .where(eq(tokens.sceneId, sceneId));
  }

  /** The hidden tokens of the scene (a linked one controlled by its character's controllers), in one
   *  query: what the veil of a snapshot or of the hidden lights needs. */
  async veilOfScene(sceneId: string): Promise<HiddenTokenPo[]> {
    const found = await this.db
      .select({ token: tokens, controllerIds: HOLDER_CONTROLLER_IDS, patrol: PATROL_OF_TOKEN })
      .from(tokens)
      .where(and(eq(tokens.sceneId, sceneId), eq(tokens.hidden, true)))
      .orderBy(asc(tokens.createdAt), asc(tokens.id));
    return found.map((row) => ({ ...row, patrol: patrolPoOf(row.patrol) }));
  }

  /** Who controls a token with magic sight in the scene (a linked one, by its character's
   *  controllers), each once: the seers of its veil. One query, only when the veil is not empty. */
  async magicSeersOfScene(sceneId: string): Promise<string[]> {
    const found = await this.db
      .select({ controllerIds: HOLDER_CONTROLLER_IDS })
      .from(tokens)
      .where(and(eq(tokens.sceneId, sceneId), isNotNull(tokens.magicSight)));
    return [...new Set(found.flatMap(({ controllerIds }) => controllerIds))];
  }

  /** Hides or shows the listed tokens; one of another scene is not written (§2.6). Returns the
   *  ids written. */
  async setHidden(
    sceneId: string,
    tokenIds: readonly string[],
    hidden: boolean,
  ): Promise<string[]> {
    if (tokenIds.length === 0) return [];
    const written = await this.db
      .update(tokens)
      .set({ hidden, updatedAt: sql`now()` })
      .where(and(eq(tokens.sceneId, sceneId), inArray(tokens.id, [...tokenIds])))
      .returning({ id: tokens.id });
    return written.map(({ id }) => id);
  }

  /** Every token of the scene as the stacking command reads it, in one query. */
  async stackOfScene(sceneId: string): Promise<StackTokenPo[]> {
    const found = await this.db
      .select({ token: tokens, controllerIds: HOLDER_CONTROLLER_IDS, patrol: PATROL_OF_TOKEN })
      .from(tokens)
      .where(eq(tokens.sceneId, sceneId));
    return found.map((row) => ({ ...row, patrol: patrolPoOf(row.patrol) }));
  }

  /** One `UPDATE` for the group; a token of another scene in it keeps its place (§2.6). */
  async restack(sceneId: string, stacks: readonly TokenStackPo[]): Promise<void> {
    const rows = stacks.map(({ tokenId, stackOrder }) => [tokenId, stackOrder]);
    await this.updateInScene(sceneId, [{ column: tokens.stackOrder, cast: 'integer' }], rows);
  }

  async setLayer(tokenIds: readonly string[], layer: TokenLayerPo): Promise<void> {
    await this.db
      .update(tokens)
      .set({ layer, updatedAt: sql`now()` })
      .where(inArray(tokens.id, [...tokenIds]));
  }

  async move(tokenId: string, col: number, row: number): Promise<void> {
    await this.db
      .update(tokens)
      .set({ col, row, updatedAt: sql`now()` })
      .where(eq(tokens.id, tokenId));
  }

  /** One `UPDATE` for the group; a token of another scene in it does not move (§2.6). */
  async moveMany(sceneId: string, moves: readonly TokenMovePo[]): Promise<void> {
    const rows = moves.map(({ tokenId, col, row }) => [tokenId, col, row]);
    await this.updateInScene(sceneId, [CELL_COLUMNS.col, CELL_COLUMNS.row], rows);
  }

  /** One `UPDATE` for the group; a token of another scene in it does not turn (§2.6). */
  async faceMany(sceneId: string, faces: readonly TokenFacingPo[]): Promise<void> {
    const rows = faces.map(({ tokenId, facing }) => [tokenId, facing]);
    await this.updateInScene(sceneId, [{ column: tokens.facing, cast: 'smallint' }], rows);
  }

  /** One `UPDATE` for the group; a token of another scene in it keeps its box (§2.6). A token
   *  whose size changes is left without its form (resized by hand). */
  async resizeMany(sceneId: string, boxes: readonly TokenBoxPo[]): Promise<void> {
    const rows = boxes.map(({ tokenId, col, row, width, height }) => [
      tokenId,
      col,
      row,
      width,
      height,
    ]);
    await this.updateInScene(sceneId, Object.values(CELL_COLUMNS), rows, formKeptIfSameSize());
  }

  /** The same look fields (and the defeat mark) on every listed token; an absent field is not
   *  written. A new image leaves each token without its form, unless the style names the form
   *  (a form switch). */
  async restyle(tokenIds: readonly string[], style: Partial<TokenStylePo>): Promise<void> {
    await this.db
      .update(tokens)
      .set({ ...style, ...formKeptByLook(style), updatedAt: sql`now()` })
      .where(inArray(tokens.id, [...tokenIds]));
  }

  /** The values of several bars of one token in one `UPDATE`; a bar of another token in the
   *  group does not change.
   *
   *  Example: `await dao.setBarValues(lyraId, [{ barId: pvId, values: { current: 18, max: 30, temp: 0 } }])` */
  async setBarValues(tokenId: string, writes: readonly BarValuesWritePo[]): Promise<void> {
    if (writes.length === 0) return;
    const columns = [
      { column: tokenBars.current, cast: 'integer' },
      { column: tokenBars.max, cast: 'integer' },
      { column: tokenBars.temp, cast: 'integer' },
    ];
    const rows = writes.map(({ barId, values }) => [
      barId,
      values.current,
      values.max,
      values.temp,
    ]);
    const where = eq(tokenBars.tokenId, tokenId);
    await this.db.execute(
      updateManySql({ table: tokenBars, key: tokenBars.id, columns, rows, where }),
    );
  }

  /** Several statements (forms, token, bars, controllers): run it on the `tx` DAO. */
  async update(tokenId: string, update: TokenUpdatePo): Promise<void> {
    if (update.forms) await this.forms.replace(tokenId, update.forms);
    if (update.barPhases) {
      await this.phases.replace([{ holder: { tokenId }, phases: update.barPhases }]);
    }
    await this.db
      .update(tokens)
      .set({ ...update.fields, updatedAt: sql`now()` })
      .where(eq(tokens.id, tokenId));
    await this.hanging.replaceBarsAndControllers(tokenId, update.bars, update.controllerIds);
  }

  /** Writes only the fields given, on the token alone (a linked token's own part of an update). */
  async updateFields(tokenId: string, fields: Partial<TokenFieldsPo>): Promise<void> {
    await this.db
      .update(tokens)
      .set({ ...fields, updatedAt: sql`now()` })
      .where(eq(tokens.id, tokenId));
  }

  async delete(tokenId: string): Promise<void> {
    await this.db.delete(tokens).where(eq(tokens.id, tokenId));
  }

  /** Deletes only the tokens of `sceneId`; bars, controllers and combatants go by cascade. */
  async deleteMany(sceneId: string, tokenIds: readonly string[]): Promise<void> {
    if (tokenIds.length === 0) return;
    await this.db
      .delete(tokens)
      .where(and(eq(tokens.sceneId, sceneId), inArray(tokens.id, [...tokenIds])));
  }

  private async copyTokensBy(map: SQL, toSceneId: string): Promise<void> {
    // The shown form is pointed at its copy once the forms are copied (`TokenFormsDao.copyBy`).
    const replaced = {
      id: sql`${COPY_MAP}.new_id`,
      sceneId: sql`${toSceneId}::uuid`,
      activeFormId: sql`NULL::uuid`,
    };
    // The copies get new `stack_order` numbers in this order, which keeps who is on top.
    const source = sql`FROM ${tokens} JOIN ${map} ON ${tokens.id} = ${COPY_MAP}.old_id ORDER BY ${tokens.stackOrder}`;
    await this.db.execute(copyRowsSql(tokens, replaced, source));
  }

  private async updateInScene(
    sceneId: string,
    columns: readonly UpdatedColumn[],
    rows: readonly (readonly unknown[])[],
    alsoSetMore?: SQL,
  ): Promise<void> {
    if (rows.length === 0) return;
    const where = eq(tokens.sceneId, sceneId);
    const touched = sql`${sql.identifier(tokens.updatedAt.name)} = now()`;
    const alsoSet = alsoSetMore ? sql`${touched}, ${alsoSetMore}` : touched;
    await this.db.execute(
      updateManySql({ table: tokens, key: tokens.id, columns, rows, where, alsoSet }),
    );
  }

  private async rowOf(token: TokenPo): Promise<TokenRow> {
    const [row] = await this.rowsOf([token]);
    if (!row) throw new Error(`token ${token.id} vanished while its bars were read`);
    return row;
  }

  // A linked token comes composed with its character; two more reads (the characters, their
  // bars) only when some token is linked. Every row is of one scene, so of one table.
  private async rowsOf(found: readonly TokenPo[]): Promise<TokenRow[]> {
    const own = await this.hangingOf(found);
    const linked = [...new Set(found.flatMap(({ characterId: id }) => (id ? [id] : [])))];
    const [first] = found;
    if (!first || linked.length === 0) return own;
    const worn = await this.characters.findManyAtSceneTable(first.sceneId, linked);
    const byId = new Map(worn.map((row) => [row.character.id, row]));
    return own.map((row) => composedTokenRow(row, byId.get(row.token.characterId ?? '')));
  }

  private async hangingOf(found: readonly TokenPo[]): Promise<TokenRow[]> {
    if (found.length === 0) return [];
    const ids = found.map(({ id }) => id);
    const bars = await this.db
      .select()
      .from(tokenBars)
      .where(inArray(tokenBars.tokenId, ids))
      .orderBy(asc(tokenBars.position));
    const hanging = await this.db
      .select({
        tokenId: tokens.id,
        controllerIds: OWN_CONTROLLER_IDS,
        forms: FORMS_OF_TOKEN,
        barPhases: PHASES_OF_TOKEN,
        patrol: PATROL_OF_TOKEN,
      })
      .from(tokens)
      .where(inArray(tokens.id, ids));
    const byId = new Map(hanging.map((each) => [each.tokenId, each]));
    return found.map((token) => ({
      token,
      bars: bars.filter((bar) => bar.tokenId === token.id),
      controllerIds: byId.get(token.id)?.controllerIds ?? [],
      forms: byId.get(token.id)?.forms ?? [],
      barPhases: byId.get(token.id)?.barPhases ?? [],
      patrol: patrolPoOf(byId.get(token.id)?.patrol ?? null),
    }));
  }
}

// Who controls a token, `{}` for none: a linked one, whoever controls its character.
// Spelled out with the table names: a select from one table drops the qualifier of its columns.
const HOLDER_CONTROLLER_IDS = sql<string[]>`${sql.raw(
  `case when "tokens"."character_id" is null then coalesce((select array_agg(c.user_id::text) from token_controllers AS c where c.token_id = "tokens"."id"), '{}') else coalesce((select array_agg(c.user_id::text order by c.user_id) from character_controllers AS c where c.character_id = "tokens"."character_id"), '{}') end`,
)}`;

// The token's own controllers, `{}` for none, as a column of a select from `tokens`.
// Spelled out with the table names: a select from one table drops the qualifier of its columns.
const OWN_CONTROLLER_IDS = sql<string[]>`coalesce((${sql.raw(
  `select array_agg(c.user_id::text) from token_controllers AS c where c.token_id = "tokens"."id"`,
)}), '{}')`;

const DRAG_COLUMNS = {
  scene: {
    id: scenes.id,
    widthCells: scenes.widthCells,
    heightCells: scenes.heightCells,
    version: scenes.version,
    visibility: scenes.visibility,
    hiddenByFolder: hiddenByFolderSql('"scenes"."folder_id"'),
    isActive: IS_GROUP_GRID,
  },
  tokenId: tokens.id,
  layer: tokens.layer,
  width: tokens.width,
  height: tokens.height,
  hidden: tokens.hidden,
  controllerIds: HOLDER_CONTROLLER_IDS,
};

type DragColumnsRow = Readonly<{
  tokenId: string | null;
  layer: TokenPo['layer'] | null;
  width: number | null;
  height: number | null;
  hidden: boolean | null;
  controllerIds: string[];
}>;

// The scene comes once per token row; a scene with none of the tokens still comes, with nulls.
function dragTokenOf(row: DragColumnsRow): DragTokenPo[] {
  const { tokenId: id, layer, width, height, controllerIds } = row;
  if (id === null || layer === null || width === null || height === null) return [];
  return [{ token: { id, layer, width, height, hidden: row.hidden ?? false }, controllerIds }];
}

const CELL_COLUMNS = {
  col: { column: tokens.col, cast: 'double precision' },
  row: { column: tokens.row, cast: 'double precision' },
  width: { column: tokens.width, cast: 'double precision' },
  height: { column: tokens.height, cast: 'double precision' },
} as const satisfies Record<string, UpdatedColumn>;
