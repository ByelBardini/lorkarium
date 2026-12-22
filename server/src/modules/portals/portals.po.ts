import { DRAWING_PALETTE, type DrawingColorDto } from '@lorkarium/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { paletteOrHexSql } from '../../database/palette-or-hex-sql';
import { assets } from '../assets/assets.po';
import { scenes } from '../scenes/scenes.po';

// A pair of linked portals on a grid: one row holds both ends, so they are born, change and go
// together. Each end covers whole cells from its top left one.
export const portals = pgTable(
  'portals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sceneId: uuid('scene_id')
      .notNull()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    name: text('name'),
    color: text('color').$type<DrawingColorDto>().notNull(),
    // Only the masters are told of a hidden pair.
    hidden: boolean('hidden').notNull().default(false),
    aCol: smallint('a_col').notNull(),
    aRow: smallint('a_row').notNull(),
    aWidth: smallint('a_width').notNull(),
    aHeight: smallint('a_height').notNull(),
    // Losing the image (set null) leaves the end with its ring.
    aImageAssetId: uuid('a_image_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    bCol: smallint('b_col').notNull(),
    bRow: smallint('b_row').notNull(),
    bWidth: smallint('b_width').notNull(),
    bHeight: smallint('b_height').notNull(),
    bImageAssetId: uuid('b_image_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('portals_scene_id_idx').on(table.sceneId),
    // Fitting the grid without overlapping is the rule's: the grid can shrink.
    check(
      'portals_sides',
      sql`${table.aWidth} BETWEEN 1 AND 10 AND ${table.aHeight} BETWEEN 1 AND 10 AND ${table.bWidth} BETWEEN 1 AND 10 AND ${table.bHeight} BETWEEN 1 AND 10`,
    ),
    check('portals_color_value', paletteOrHexSql(table.color, DRAWING_PALETTE)),
  ],
);

export type PortalPo = typeof portals.$inferSelect;
export type NewPortalPo = Omit<typeof portals.$inferInsert, 'id' | 'createdAt'>;
/** What an edit writes: the whole content of the pair, never its scene nor `hidden`. */
export type PortalContentPo = Omit<PortalPo, 'id' | 'sceneId' | 'hidden' | 'createdAt'>;
