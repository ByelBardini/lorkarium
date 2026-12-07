import {
  CUSTOM_DIE_SHAPES,
  MEMBER_COLOR_NAMES,
  type CustomDieFaceDto,
  type CustomDieShapeDto,
  type MemberColorDto,
} from '@lorkarium/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { paletteOrHexSql } from '../../database/palette-or-hex-sql';
import { assets } from '../assets/assets.po';
import { campaigns } from '../campaigns/campaigns.po';

/** A symbol of the table's list (Sucesso, Falha, Vantagem…), which the faces give and a roll
 *  tallies. Only the master edits the list. */
export const customDieSymbols = pgTable(
  'custom_die_symbols',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // A name of the member palette or a custom #rrggbb (the CHECK below).
    color: text('color').$type<MemberColorDto>().notNull(),
    // The symbol this one cancels 1 to 1; losing it only drops the pair, never the symbol.
    cancelsSymbolId: uuid('cancels_symbol_id').references((): AnyPgColumn => customDieSymbols.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('custom_die_symbols_campaign_id_idx').on(table.campaignId),
    // Deleting a symbol sets null on whoever cancelled it: without it, a scan of every table's.
    index('custom_die_symbols_cancels_symbol_id_idx').on(table.cancelsSymbolId),
    uniqueIndex('custom_die_symbols_campaign_name_unique').on(
      table.campaignId,
      sql`lower(${table.name})`,
    ),
    check('custom_die_symbols_color', paletteOrHexSql(table.color, MEMBER_COLOR_NAMES)),
  ],
);

const SHAPES_SQL = sql.raw(CUSTOM_DIE_SHAPES.map((shape) => `'${shape}'`).join(', '));

/** A die of the table: faces with label, image and options over one of the physical shapes. */
export const customDice = pgTable(
  'custom_dice',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    // The notation's `dCODE`; fixed after creation, so saved rolls and sheets never break.
    code: text('code').notNull(),
    name: text('name').notNull(),
    // Text with a CHECK, not a pg enum: a new shape needs no recreated type.
    shape: text('shape').$type<CustomDieShapeDto>().notNull(),
    // Always read and written whole with the die; no query filters by a face but the symbol use.
    faces: jsonb('faces').$type<CustomDieFaceDto[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('custom_dice_campaign_id_idx').on(table.campaignId),
    uniqueIndex('custom_dice_campaign_code_unique').on(table.campaignId, sql`lower(${table.code})`),
    check('custom_dice_shape', sql`${table.shape} IN (${SHAPES_SQL})`),
  ],
);

// The images of the faces live in the jsonb; this table is the foreign key that keeps the
// hourly sweep of loose files from deleting one in use. Rewritten on every save of the die.
export const customDieFaceAssets = pgTable(
  'custom_die_face_assets',
  {
    customDieId: uuid('custom_die_id')
      .notNull()
      .references(() => customDice.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.customDieId, table.assetId] }),
    // The sweep's anti join and the cascade from a deleted asset look rows up by the asset.
    index('custom_die_face_assets_asset_id_idx').on(table.assetId),
  ],
);

export type CustomDieSymbolPo = typeof customDieSymbols.$inferSelect;
export type CustomDiePo = typeof customDice.$inferSelect;
