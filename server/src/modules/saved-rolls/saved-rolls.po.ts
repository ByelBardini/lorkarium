import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { campaignMembers } from '../campaigns/campaign-members.po';

/** One piece of a saved roll as the `parts` column keeps it. */
export type SavedRollPartPo = Readonly<{ label: string | null; expression: string }>;

// The folders a member keeps at one table, nested up to SAVED_ROLL_FOLDER_DEPTH_MAX levels, owned
// like the rolls. Deleting one lifts its subfolders and rolls to its parent (the service's rule);
// the set null of both keys is only the fallback.
export const savedRollFolders = pgTable(
  'saved_roll_folders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id').notNull(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    parentId: uuid('parent_id').references((): AnyPgColumn => savedRollFolders.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'saved_roll_folders_member_fk',
      columns: [table.campaignId, table.userId],
      foreignColumns: [campaignMembers.campaignId, campaignMembers.userId],
    }).onDelete('cascade'),
    uniqueIndex('saved_roll_folders_member_name_unique').on(
      table.campaignId,
      table.userId,
      table.nameKey,
    ),
    // Deleting a folder nulls this: without it the FK action scans the folders of every table.
    index('saved_roll_folders_parent_idx')
      .on(table.parentId)
      .where(sql`${table.parentId} IS NOT NULL`),
    check('saved_roll_folders_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 40`),
  ],
);

// The rolls a member keeps at one table, seen and edited only by that member. The composite key
// to campaign_members takes them along when the member leaves (or the table is deleted).
// `name_key` is the name without case or accent, computed by the app: Postgres has no unaccent
// without an extension.
export const savedRolls = pgTable(
  'saved_rolls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id').notNull(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    folderId: uuid('folder_id').references(() => savedRollFolders.id, { onDelete: 'set null' }),
    parts: jsonb('parts').$type<SavedRollPartPo[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'saved_rolls_member_fk',
      columns: [table.campaignId, table.userId],
      foreignColumns: [campaignMembers.campaignId, campaignMembers.userId],
    }).onDelete('cascade'),
    uniqueIndex('saved_rolls_member_name_unique').on(table.campaignId, table.userId, table.nameKey),
    // Deleting a folder nulls this: without it the FK action scans the rolls of every table.
    index('saved_rolls_folder_idx')
      .on(table.folderId)
      .where(sql`${table.folderId} IS NOT NULL`),
    check('saved_rolls_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 40`),
  ],
);

export type SavedRollPo = typeof savedRolls.$inferSelect;
export type NewSavedRollPo = typeof savedRolls.$inferInsert;
/** What an edit saves: an absent key stays; the name always travels with its key. */
export type SavedRollChangesPo = Partial<
  Pick<SavedRollPo, 'name' | 'nameKey' | 'folderId' | 'parts'>
>;

export type SavedRollFolderPo = typeof savedRollFolders.$inferSelect;
export type NewSavedRollFolderPo = typeof savedRollFolders.$inferInsert;
/** What a folder edit saves: an absent key stays; the name always travels with its key. */
export type SavedRollFolderChangesPo = Partial<
  Pick<SavedRollFolderPo, 'name' | 'nameKey' | 'parentId'>
>;
