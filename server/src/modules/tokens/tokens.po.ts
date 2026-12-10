import { LIGHT_COLORS, type LightColorDto } from '@lorkarium/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { paletteOrHexSql } from '../../database/palette-or-hex-sql';
import { assets } from '../assets/assets.po';
import { users } from '../auth/users.po';
import { characters } from '../characters/characters.po';
import { scenes } from '../scenes/scenes.po';
import {
  auraColorSql,
  auraColumns,
  auraFieldsSql,
  auraShapeSql,
  barColorSql,
  barColumns,
  boxSizeColumns,
  framingCheckSql,
  framingColumns,
  halfCellSizeSql,
  tokenFrame,
  tokenLayer,
  tokenSide,
} from './token-columns.po';

export {
  auraEffect,
  barDisplay,
  barVisibility,
  tokenAuraKind,
  tokenFrame,
  tokenLayer,
  tokenSide,
} from './token-columns.po';

export const tokens = pgTable(
  'tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sceneId: uuid('scene_id')
      .notNull()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    initials: text('initials').notNull(),
    side: tokenSide('side').notNull(),
    // In cells: a width × height box (steps of half a cell) anchored at (col, row) (steps of 1/64).
    ...boxSizeColumns(),
    col: doublePrecision('col').notNull(),
    row: doublePrecision('row').notNull(),
    layer: tokenLayer('layer').notNull().default('tokens'),
    // Who draws over whom inside a layer: greater is on top. By default (not always), so a
    // restack may rewrite the values.
    stackOrder: integer('stack_order').notNull().generatedByDefaultAsIdentity(),
    // The look: not a secret, every audience gets it. Losing the asset brings the initials back.
    imageAssetId: uuid('image_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    frame: tokenFrame('frame').notNull().default('square'),
    ...framingColumns(),
    flipX: boolean('flip_x').notNull().default(false),
    flipY: boolean('flip_y').notNull().default(false),
    // The red cross of a fallen foe: only a restyle marks it, a new token is alive.
    defeated: boolean('defeated').notNull().default(false),
    // Degrees, 0 = looking right, clockwise on screen (game-core `Facing`).
    facing: smallint('facing').notNull().default(0),
    // How wide it sees around its facing, in whole degrees (game-core `ConeAngle`); 360 = every
    // side. Outside `sight` because a blind token also looks in a cone.
    sightAngle: smallint('sight_angle').notNull().default(360),
    // How far it sees, in cells (game-core `SightRange`); both null = it does not see. A CHECK
    // passes on NULL, so the second branch names both as not null.
    sightBright: numeric('sight_bright', { precision: 6, scale: 2 }),
    sightDim: numeric('sight_dim', { precision: 6, scale: 2 }),
    // The light it gives off, in cells (game-core `LightRange`); both null = no light. Whoever
    // controls it lights and puts it out (`lightLit`); a new token is lit.
    lightBright: numeric('light_bright', { precision: 6, scale: 2 }),
    lightDim: numeric('light_dim', { precision: 6, scale: 2 }),
    lightLit: boolean('light_lit').notNull().default(true),
    // Null is neutral; only a light with a range has a color (CHECK tokens_light_color).
    lightColor: text('light_color').$type<LightColorDto>(),
    // How wide the beam opens toward the facing (a lantern); 360 = every side, and no light
    // brings it back to 360.
    lightAngle: smallint('light_angle').notNull().default(360),
    ...auraColumns(),
    // Hidden from the players: only the masters and its controllers ever receive it.
    hidden: boolean('hidden').notNull().default(false),
    // Cuts sight and light like a curtain, by the art's shape (`docs/context/tokens/bloqueio-de-visao.md`).
    blocksSight: boolean('blocks_sight').notNull().default(false),
    // Sees invisible tokens up to this many cells (game-core `magicSightLevel`); null = none.
    // Only the master sets it, and it is no secret.
    magicSight: numeric('magic_sight', { precision: 6, scale: 2 }),
    // The character this token is an instance of: it lends its identity, look, bars,
    // controllers, conditions and defeat mark. Losing the character unlinks the token.
    characterId: uuid('character_id').references((): AnyPgColumn => characters.id, {
      onDelete: 'set null',
    }),
    // Who created it: a player edits and deletes only their own (game-core `token-rights`).
    // Null = made before authorship was kept, or the account is gone (only the master then).
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    // The form it shows now, in this grid: one of its own, or of its character's when linked.
    // Losing the form, or changing the image or the size by hand, leaves it without one.
    activeFormId: uuid('active_form_id').references((): AnyPgColumn => tokenForms.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tokens_scene_id_idx').on(table.sceneId),
    // One token of each character per grid.
    unique('tokens_scene_id_character_id_unique').on(table.sceneId, table.characterId),
    // Deleting a form or a character sets these to null: without an index the FK action scans the
    // tokens of every campaign, under the scene lock.
    index('tokens_active_form_idx')
      .on(table.activeFormId)
      .where(sql`${table.activeFormId} IS NOT NULL`),
    index('tokens_character_idx')
      .on(table.characterId)
      .where(sql`${table.characterId} IS NOT NULL`),
    check('tokens_facing_range', sql`${table.facing} >= 0 AND ${table.facing} <= 359`),
    check('tokens_sight_angle', sql`${table.sightAngle} BETWEEN 1 AND 360`),
    check('tokens_light_angle', sql`${table.lightAngle} BETWEEN 1 AND 360`),
    check(
      'tokens_sight_range',
      sql`(${table.sightBright} IS NULL AND ${table.sightDim} IS NULL) OR (${table.sightBright} IS NOT NULL AND ${table.sightDim} IS NOT NULL AND ${table.sightBright} BETWEEN 0 AND 100 AND ${table.sightDim} BETWEEN 0 AND 100)`,
    ),
    check(
      'tokens_light_range',
      sql`(${table.lightBright} IS NULL AND ${table.lightDim} IS NULL) OR (${table.lightBright} IS NOT NULL AND ${table.lightDim} IS NOT NULL AND ${table.lightBright} BETWEEN 0 AND 100 AND ${table.lightDim} BETWEEN 0 AND 100)`,
    ),
    check(
      'tokens_magic_sight_range',
      sql`${table.magicSight} IS NULL OR ${table.magicSight} BETWEEN 0 AND 100`,
    ),
    check(
      'tokens_light_color',
      sql`${table.lightColor} IS NULL OR ${table.lightBright} IS NOT NULL`,
    ),
    check('tokens_light_color_value', paletteOrHexSql(table.lightColor, LIGHT_COLORS)),
    // The aura rules, shared with the character (token-columns.po.ts).
    check('tokens_aura_shape', auraShapeSql(table)),
    check('tokens_aura_fields', auraFieldsSql(table)),
    check('tokens_aura_color_value', auraColorSql(table)),
    check('tokens_framing', framingCheckSql(table)),
    check(
      'tokens_box_steps',
      sql`${table.col} >= 0 AND ${table.row} >= 0 AND ${table.width} BETWEEN 0.5 AND 10 AND ${table.height} BETWEEN 0.5 AND 10 AND (${table.col} * 64) = floor(${table.col} * 64) AND (${table.row} * 64) = floor(${table.row} * 64) AND (${table.width} * 2) = floor(${table.width} * 2) AND (${table.height} * 2) = floor(${table.height} * 2)`,
    ),
  ],
);

// Spec §6 TokenController: the members who may move the token and touch its bars.
export const tokenControllers = pgTable(
  'token_controllers',
  {
    tokenId: uuid('token_id')
      .notNull()
      .references(() => tokens.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.tokenId, table.userId] })],
);

// The `currentHp`/`maxHp` of spec §6, generalized: N bars per token, position 0 drawn on it.
export const tokenBars = pgTable(
  'token_bars',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenId: uuid('token_id')
      .notNull()
      .references(() => tokens.id, { onDelete: 'cascade' }),
    ...barColumns(),
  },
  (table) => [
    unique('token_bars_token_id_position_unique').on(table.tokenId, table.position),
    check('token_bars_color_value', barColorSql(table.color)),
  ],
);

// The named forms of a free token, or of a character (its tokens share them in every grid): the
// image and the size it takes when switched to, position 0 the base. Losing the asset brings the
// initials back.
export const tokenForms = pgTable(
  'token_forms',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenId: uuid('token_id').references(() => tokens.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id').references((): AnyPgColumn => characters.id, {
      onDelete: 'cascade',
    }),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    imageAssetId: uuid('image_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    width: doublePrecision('width').notNull(),
    height: doublePrecision('height').notNull(),
    frame: tokenFrame('frame').notNull().default('square'),
    ...framingColumns(),
  },
  (table) => [
    unique('token_forms_token_id_position_unique').on(table.tokenId, table.position),
    unique('token_forms_character_id_position_unique').on(table.characterId, table.position),
    check('token_forms_one_holder', sql`num_nonnulls(${table.tokenId}, ${table.characterId}) = 1`),
    check('token_forms_size_half_cells', halfCellSizeSql(table.width, table.height)),
    check('token_forms_framing', framingCheckSql(table)),
  ],
);

// The phases of the main bar ("up to N%" → an image), held by one of: a free token (its own art),
// a character (its tokens' own art in every grid) or a form (while it is shown). Losing the asset
// brings the usual art back.
export const tokenBarPhases = pgTable(
  'token_bar_phases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenId: uuid('token_id').references(() => tokens.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id').references((): AnyPgColumn => characters.id, {
      onDelete: 'cascade',
    }),
    formId: uuid('form_id').references(() => tokenForms.id, { onDelete: 'cascade' }),
    upTo: smallint('up_to').notNull(),
    imageAssetId: uuid('image_asset_id').references(() => assets.id, { onDelete: 'set null' }),
  },
  (table) => [
    unique('token_bar_phases_token_id_up_to_unique').on(table.tokenId, table.upTo),
    unique('token_bar_phases_character_id_up_to_unique').on(table.characterId, table.upTo),
    unique('token_bar_phases_form_id_up_to_unique').on(table.formId, table.upTo),
    check(
      'token_bar_phases_one_holder',
      sql`num_nonnulls(${table.tokenId}, ${table.characterId}, ${table.formId}) = 1`,
    ),
    check('token_bar_phases_up_to_percent', sql`${table.upTo} BETWEEN 0 AND 100`),
    // Deleting an asset sets the image to null: without an index the FK action scans every phase.
    index('token_bar_phases_image_idx')
      .on(table.imageAssetId)
      .where(sql`${table.imageAssetId} IS NOT NULL`),
  ],
);

export type TokenPo = typeof tokens.$inferSelect;
export type NewTokenPo = typeof tokens.$inferInsert;
export type TokenBarPo = typeof tokenBars.$inferSelect;
export type TokenBarInputPo = Omit<typeof tokenBars.$inferInsert, 'id' | 'tokenId' | 'position'>;
/** One phase as read and written, without its holder (a list is ordered by `upTo`, highest first). */
export type BarPhasePo = Pick<typeof tokenBarPhases.$inferSelect, 'upTo' | 'imageAssetId'>;
/** The phases a form keeps (read with it, written with it). */
export type FormPhasesPo = Readonly<{ phases: readonly BarPhasePo[] }>;
/** A form row without its holder, as inserted. */
export type FormRowPo = Omit<typeof tokenForms.$inferSelect, 'tokenId' | 'characterId'>;
/** A form without its holder: as a character keeps it, with its phases. */
export type CharacterFormPo = FormRowPo & FormPhasesPo;
/** A form as a token reads it, its own or (linked) its character's. */
export type TokenFormPo = CharacterFormPo & Readonly<{ tokenId: string }>;
/** A form as a write sends it, in list order; `id` is kept only when the holder already has it. */
export type TokenFormInputPo = Pick<
  CharacterFormPo,
  'id' | 'name' | 'imageAssetId' | 'width' | 'height' | 'frame' | 'phases' | keyof TokenFramingPo
>;
export type BarValuesPo = Pick<TokenBarPo, 'current' | 'max' | 'temp'>;
/** The new values of one bar of a group write (a token's or a character's). */
export type BarValuesWritePo = Readonly<{ barId: string; values: BarValuesPo }>;
export type TokenLayerPo = TokenPo['layer'];
/** The three framing columns, written always together (all null = centered at zoom 1). */
export type TokenFramingPo = Pick<TokenPo, 'framingX' | 'framingY' | 'framingZoom'>;
export type TokenLookPo = Pick<TokenPo, 'imageAssetId' | 'frame' | 'flipX' | 'flipY'> &
  TokenFramingPo;
/** The seven aura columns, written always together (all null = no aura). */
export type TokenAuraPo = Pick<
  TokenPo,
  | 'auraKind'
  | 'auraRadius'
  | 'auraColor'
  | 'auraEffect'
  | 'auraImageAssetId'
  | 'auraOpacity'
  | 'auraImageShape'
>;
/** What `token:restyleMany` saves: the look, the defeat mark and the light switch (which
 *  `token:update` never sends) and the aura; `activeFormId` only from a form switch. */
export type TokenStylePo = TokenLookPo &
  Pick<TokenPo, 'defeated' | 'lightLit'> &
  TokenAuraPo &
  Partial<Pick<TokenPo, 'activeFormId'>>;
export type TokenSightPo = Pick<TokenPo, 'sightBright' | 'sightDim'>;
export type TokenLightPo = Pick<TokenPo, 'lightBright' | 'lightDim' | 'lightColor' | 'lightAngle'>;
/** What `token:update` saves; an absent look field keeps what the token has. */
export type TokenFieldsPo = Pick<TokenPo, 'name' | 'initials' | 'side' | 'width' | 'height'> &
  Partial<TokenLookPo> &
  Partial<TokenSightPo> &
  Partial<TokenLightPo> &
  Partial<TokenAuraPo> &
  Partial<Pick<TokenPo, 'sightAngle' | 'activeFormId' | 'blocksSight' | 'magicSight'>>;
