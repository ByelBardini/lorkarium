import { and, asc, eq, inArray, notInArray, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '../../database/transaction';
import { PLAN_ACCOUNT_COLUMNS } from '../auth/users.dao';
import { users, type UserPlanPo } from '../auth/users.po';
import { updateManySql } from '../../database/update-many';
import { campaignMembers, type CampaignMemberPo } from '../campaigns/campaign-members.po';
import { campaigns } from '../campaigns/campaigns.po';
import { ConditionsDao, type ActiveConditionRow } from '../conditions/conditions.dao';
import { scenes } from '../scenes/scenes.po';
import {
  PHASES_OF_CHARACTER,
  TokenBarPhasesDao,
  phasesJsonSql,
} from '../tokens/token-bar-phases.dao';
import { formPhasesOf, formRowOnly, formRowsOf } from '../tokens/token-forms.dao';
import {
  tokenForms,
  tokens,
  type BarPhasePo,
  type BarValuesWritePo,
  type CharacterFormPo,
  type TokenFormInputPo,
} from '../tokens/tokens.po';
import {
  characterBars,
  characterControllers,
  characters,
  type CharacterBarInputPo,
  type CharacterBarPo,
  type CharacterChangesPo,
  type CharacterLookChangesPo,
  type CharacterPo,
  type NewCharacterPo,
} from './characters.po';

/** What a linked token wears of its character: the character, its bars and forms by position, who
 *  controls it, and the role its player has at the table now (`null` = nobody's, or its player
 *  left). */
export type WornCharacterRow = Readonly<{
  character: CharacterPo;
  bars: readonly CharacterBarPo[];
  forms: readonly CharacterFormPo[];
  /** The phases of the main bar its tokens follow while they show no form. */
  barPhases: readonly BarPhasePo[];
  controllerIds: readonly string[];
  holderRole: CampaignMemberPo['role'] | null;
}>;

/** A token that wears a character, as the phase of its main bar needs it (in any grid). */
export type LinkedTokenPo = Readonly<{
  tokenId: string;
  activeFormId: string | null;
  hidden: boolean;
}>;

/** A character whole: what its tokens wear and its active conditions (every `character:changed`
 *  carries them); `linkedTokens` only when it holds bar phases (none read otherwise). */
export type CharacterRow = WornCharacterRow &
  Readonly<{ conditions: readonly ActiveConditionRow[]; linkedTokens?: readonly LinkedTokenPo[] }>;

/** A character to insert: its bars in order (their position) and its controllers. */
export type NewCharacterRow = Readonly<{
  character: NewCharacterPo;
  bars: readonly CharacterBarInputPo[];
  controllerIds: readonly string[];
}>;

// The membership of the character's player, if they are still at its table.
const holderMembership = and(
  eq(campaignMembers.campaignId, characters.campaignId),
  eq(campaignMembers.userId, characters.userId),
);

// Spelled out with the table names: the subquery reads the outer row of `characters`.
const CONTROLLER_IDS = sql<string[]>`coalesce((${sql.raw(
  `select array_agg(c.user_id::text order by c.user_id) from character_controllers AS c where c.character_id = "characters"."id"`,
)}), '{}')`;

// The same way: one json column, so the forms cost no statement of their own.
const FORMS_OF_CHARACTER = sql<CharacterFormPo[]>`coalesce((${sql.raw(
  `select json_agg(json_build_object('id', f.id, 'position', f.position, 'name', f.name, 'imageAssetId', f.image_asset_id, 'width', f.width, 'height', f.height, 'frame', f.frame, 'framingX', f.framing_x::text, 'framingY', f.framing_y::text, 'framingZoom', f.framing_zoom::text, 'phases', ${phasesJsonSql('form_id', 'f.id')}) order by f.position) from token_forms AS f where f.character_id = "characters"."id"`,
)}), '[]'::json)`;

// Past every position a list can hold: the kept forms step aside before taking their new places.
const FORM_POSITIONS_ASIDE = 1000;

const FORM_COLUMNS_FROM_INSERT = {
  position: sql`excluded.position`,
  name: sql`excluded.name`,
  imageAssetId: sql`excluded.image_asset_id`,
  width: sql`excluded.width`,
  height: sql`excluded.height`,
  frame: sql`excluded.frame`,
  framingX: sql`excluded.framing_x`,
  framingY: sql`excluded.framing_y`,
  framingZoom: sql`excluded.framing_zoom`,
};

/** The characters of a table. Every read filters by the campaign (§2.6); writes spanning tables
 *  (insert, replace) must run on a DAO built with a `tx`.
 *
 *  Example: `await new CharactersDao(tx).findInCampaign(vharnId, lyraId)` */
/** The characters' version of a table, locked, and the plan of its owner (`effectiveLimitsOf`). */
export type CharactersLockPo = Readonly<{ version: number; owner: UserPlanPo }>;

export class CharactersDao {
  private readonly conditions: ConditionsDao;
  private readonly phases: TokenBarPhasesDao;

  constructor(private readonly db: DatabaseExecutor) {
    this.conditions = new ConditionsDao(db);
    this.phases = new TokenBarPhasesDao(db);
  }

  /** The phases of the main bar its tokens follow without a form, replaced as a list.
   *
   *  Example: `await dao.replaceBarPhases(lyraId, [{ upTo: 50, imageAssetId: hurtId }])` */
  async replaceBarPhases(characterId: string, phases: readonly BarPhasePo[]): Promise<void> {
    await this.phases.replace([{ holder: { characterId }, phases }]);
  }

  /** Every character of the table, oldest first, the stored ones included. */
  async listOfCampaign(campaignId: string): Promise<CharacterRow[]> {
    return this.rowsWhere(eq(characters.campaignId, campaignId));
  }

  /** The asked characters found at the table (an id of another table is left out), in bulk: the
   *  characters of the tokens linked in one grid.
   *
   *  Example: `await dao.findManyInCampaign(vharnId, [lyraId, bramId])` */
  async findManyInCampaign(
    campaignId: string,
    characterIds: readonly string[],
  ): Promise<CharacterRow[]> {
    if (characterIds.length === 0) return [];
    const asked = inArray(characters.id, [...characterIds]);
    return this.rowsWhere(and(eq(characters.campaignId, campaignId), asked));
  }

  /** The asked characters of the table `sceneId` belongs to (an id of another table is left
   *  out), in bulk: what the tokens of one grid read to wear their characters, without the
   *  campaign at hand (§2.6 by the scene's own table). Without their conditions: a grid reads
   *  those with its tokens' own, in one query.
   *
   *  Example: `await dao.findManyAtSceneTable(estradaId, [lyraId])` */
  async findManyAtSceneTable(
    sceneId: string,
    characterIds: readonly string[],
  ): Promise<WornCharacterRow[]> {
    if (characterIds.length === 0) return [];
    const table = this.db
      .select({ id: scenes.campaignId })
      .from(scenes)
      .where(eq(scenes.id, sceneId));
    const asked = inArray(characters.id, [...characterIds]);
    return this.wornWhere(and(inArray(characters.campaignId, table), asked));
  }

  async findInCampaign(campaignId: string, characterId: string): Promise<CharacterRow | undefined> {
    const [row] = await this.findManyInCampaign(campaignId, [characterId]);
    return row;
  }

  /** The character of a player at a table (one at most), stored ones included. */
  async findOfUser(campaignId: string, userId: string): Promise<CharacterRow | undefined> {
    const ofUser = and(eq(characters.campaignId, campaignId), eq(characters.userId, userId));
    const [row] = await this.rowsWhere(ofUser);
    return row;
  }

  /** Several statements (character, bars, controllers): run it on the `tx` DAO. */
  async insert(row: NewCharacterRow): Promise<CharacterRow> {
    const [saved] = await this.db.insert(characters).values(row.character).returning();
    if (!saved) throw new Error(`insert into characters returned no row for ${row.character.name}`);
    await this.replaceBars(saved.id, row.bars);
    await this.replaceControllers(saved.id, row.controllerIds);
    return this.requireRow(saved);
  }

  /** Writes only the keys in `changes` (a patch: absent stays, `null` clears): the card fields,
   *  or what a linked token writes on it (identity, look, aura). */
  async update(
    characterId: string,
    changes: CharacterChangesPo & CharacterLookChangesPo,
  ): Promise<void> {
    await this.db
      .update(characters)
      .set({ ...changes, updatedAt: sql`now()` })
      .where(eq(characters.id, characterId));
  }

  /** The values of several bars of one character in one `UPDATE`; a bar of another character in
   *  the group does not change.
   *
   *  Example: `await dao.setBarValues(lyraId, [{ barId: pvId, values: { current: 18, max: 30, temp: 0 } }])` */
  async setBarValues(characterId: string, writes: readonly BarValuesWritePo[]): Promise<void> {
    if (writes.length === 0) return;
    const columns = [
      { column: characterBars.current, cast: 'integer' },
      { column: characterBars.max, cast: 'integer' },
      { column: characterBars.temp, cast: 'integer' },
    ];
    const rows = writes.map(({ barId, values }) => [
      barId,
      values.current,
      values.max,
      values.temp,
    ]);
    const where = eq(characterBars.characterId, characterId);
    const update = { table: characterBars, key: characterBars.id, columns, rows, where };
    await this.db.execute(updateManySql(update));
  }

  /** The bars of one character, replaced whole, in the order given (their position). */
  async replaceBars(characterId: string, bars: readonly CharacterBarInputPo[]): Promise<void> {
    await this.db.delete(characterBars).where(eq(characterBars.characterId, characterId));
    if (bars.length === 0) return;
    const rows = bars.map((bar, position) => ({ ...bar, characterId, position }));
    await this.db.insert(characterBars).values(rows);
  }

  /** Who controls one character, replaced whole. */
  async replaceControllers(characterId: string, userIds: readonly string[]): Promise<void> {
    const ofCharacter = eq(characterControllers.characterId, characterId);
    await this.db.delete(characterControllers).where(ofCharacter);
    if (userIds.length === 0) return;
    const rows = [...new Set(userIds)].map((userId) => ({ characterId, userId }));
    await this.db.insert(characterControllers).values(rows);
  }

  /** The forms of one character, replaced as a list, in the order given (their position), keeping
   *  the ids it had. Only the forms that left are deleted: deleting one clears it from the tokens
   *  that show it (FK set null), and the tokens of the other grids must keep the ones that stay.
   *  Several statements: run it on the `tx` DAO.
   *
   *  Example: `await dao.replaceForms(lyraId, [human, wolf])` */
  async replaceForms(characterId: string, forms: readonly TokenFormInputPo[]): Promise<void> {
    const ofCharacter = eq(tokenForms.characterId, characterId);
    const had = await this.db.select({ id: tokenForms.id }).from(tokenForms).where(ofCharacter);
    const keptIds = new Set(had.map(({ id }) => id));
    const stay = forms.map(({ id }) => id).filter((id) => keptIds.has(id));
    const leaving =
      stay.length === 0 ? ofCharacter : and(ofCharacter, notInArray(tokenForms.id, stay));
    await this.db.delete(tokenForms).where(leaving);
    if (forms.length === 0) return;
    if (stay.length > 0) await this.setFormsAside(ofCharacter);
    const rows = formRowsOf(forms, keptIds).map((form) => ({ ...form, characterId }));
    await this.db.insert(tokenForms).values(rows.map(formRowOnly)).onConflictDoUpdate({
      target: tokenForms.id,
      set: FORM_COLUMNS_FROM_INSERT,
    });
    await this.phases.replace(formPhasesOf(rows));
  }

  /** The sheet the card and the dock open first; `null` = none. The sheet must be the
   *  character's (the composite key keeps it at the table).
   *
   *  Example: `await dao.setMainSheet(lyraId, sheetId)` */
  async setMainSheet(characterId: string, sheetId: string | null): Promise<void> {
    await this.db
      .update(characters)
      .set({ mainSheetId: sheetId, updatedAt: sql`now()` })
      .where(eq(characters.id, characterId));
  }

  /** The player of a character: `null` when they leave the table (it stays, nobody's). */
  async setUser(characterId: string, userId: string | null): Promise<void> {
    await this.db
      .update(characters)
      .set({ userId, updatedAt: sql`now()` })
      .where(eq(characters.id, characterId));
  }

  /** Locks the table's row for the characters' version and reads it with the plan of the table's
   *  owner (the limits of the work), in one statement; `undefined` = no table. NO KEY UPDATE, not
   *  UPDATE, and only on the table: an insert that only references the table (a token, a
   *  drawing) takes KEY SHARE on it and must not wait for a character command, and the owner's
   *  row stays free.
   *
   *  Example: `const { version, owner } = (await new CharactersDao(tx).lockVersion(vharnId))!` */
  async lockVersion(campaignId: string): Promise<CharactersLockPo | undefined> {
    const [row] = await this.db
      .select({
        version: campaigns.charactersVersion,
        owner: PLAN_ACCOUNT_COLUMNS,
      })
      .from(campaigns)
      .innerJoin(users, eq(users.id, campaigns.ownerId))
      .where(eq(campaigns.id, campaignId))
      .for('no key update', { of: campaigns });
    return row;
  }

  /** The characters' version of the table plus one, saved and returned. */
  async bumpVersion(campaignId: string): Promise<number> {
    const [row] = await this.db
      .update(campaigns)
      .set({ charactersVersion: sql`${campaigns.charactersVersion} + 1` })
      .where(eq(campaigns.id, campaignId))
      .returning({ version: campaigns.charactersVersion });
    if (!row) throw new Error(`bump of characters_version found no campaign ${campaignId}`);
    return row.version;
  }

  /** The characters' version of the table, unlocked (a sync); `undefined` = no table. */
  async versionOf(campaignId: string): Promise<number | undefined> {
    const [row] = await this.db
      .select({ version: campaigns.charactersVersion })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    return row?.version;
  }

  // The unique position is checked row by row: swapping two forms in place would collide.
  private async setFormsAside(ofCharacter: SQL): Promise<void> {
    await this.db
      .update(tokenForms)
      .set({ position: sql`${tokenForms.position} + ${FORM_POSITIONS_ASIDE}` })
      .where(ofCharacter);
  }

  private async requireRow(saved: CharacterPo): Promise<CharacterRow> {
    const row = await this.findInCampaign(saved.campaignId, saved.id);
    if (!row) throw new Error(`character ${saved.id} vanished right after its insert`);
    return row;
  }

  // Three statements: what `wornWhere` reads, then the conditions of all of them.
  private async rowsWhere(where: SQL | undefined): Promise<CharacterRow[]> {
    const worn = await this.wornWhere(where);
    if (worn.length === 0) return [];
    const ids = worn.map(({ character }) => character.id);
    const conditions = await this.conditions.listOfCharacters(ids);
    const linked = await this.linkedTokensOf(worn.filter(holdsBarPhases));
    return worn.map((row) => ({
      ...row,
      conditions: conditions.filter(({ characterId }) => characterId === row.character.id),
      ...(linked.has(row.character.id) ? { linkedTokens: linked.get(row.character.id) } : {}),
    }));
  }

  // The tokens of the characters that hold bar phases, in every grid; no such character, no query.
  private async linkedTokensOf(
    phased: readonly WornCharacterRow[],
  ): Promise<ReadonlyMap<string, LinkedTokenPo[]>> {
    const ids = phased.map(({ character }) => character.id);
    if (ids.length === 0) return new Map();
    const found = await this.db
      .select({
        characterId: tokens.characterId,
        tokenId: tokens.id,
        activeFormId: tokens.activeFormId,
        hidden: tokens.hidden,
      })
      .from(tokens)
      .where(inArray(tokens.characterId, ids));
    const byCharacter = new Map(ids.map((id) => [id, [] as LinkedTokenPo[]]));
    for (const { characterId, ...token } of found) byCharacter.get(characterId ?? '')?.push(token);
    return byCharacter;
  }

  // Two statements: the characters with their controllers, forms and holder, then all their bars.
  private async wornWhere(where: SQL | undefined): Promise<WornCharacterRow[]> {
    const found = await this.db
      .select({
        character: characters,
        holderRole: campaignMembers.role,
        controllerIds: CONTROLLER_IDS,
        forms: FORMS_OF_CHARACTER,
        barPhases: PHASES_OF_CHARACTER,
      })
      .from(characters)
      .leftJoin(campaignMembers, holderMembership)
      .where(where)
      .orderBy(asc(characters.createdAt), asc(characters.id));
    if (found.length === 0) return [];
    const bars = await this.barsOf(found.map(({ character }) => character.id));
    return found.map(({ character, holderRole, controllerIds, forms, barPhases }) => ({
      character,
      bars: bars.filter((bar) => bar.characterId === character.id),
      forms,
      barPhases,
      controllerIds,
      holderRole,
    }));
  }

  private async barsOf(characterIds: readonly string[]): Promise<CharacterBarPo[]> {
    return this.db
      .select()
      .from(characterBars)
      .where(inArray(characterBars.characterId, [...characterIds]))
      .orderBy(asc(characterBars.position));
  }
}

function holdsBarPhases({ barPhases, forms }: WornCharacterRow): boolean {
  return barPhases.length > 0 || forms.some(({ phases }) => phases.length > 0);
}
