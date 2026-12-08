import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { assets } from '../assets/assets.po';
import { users } from '../auth/users.po';
import { scenes } from '../scenes/scenes.po';

export const campaignVisibility = pgEnum('campaign_visibility', ['public', 'private']);

export const campaignStatus = pgEnum('campaign_status', [
  'building',
  'recruiting',
  'ongoing',
  'finished',
]);

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    system: text('system'),
    status: campaignStatus('status').notNull().default('building'),
    description: text('description'),
    visibility: campaignVisibility('visibility').notNull().default('private'),
    // Canonical form (no hyphen, uppercase); the client formats it for display.
    joinCode: text('join_code').notNull().unique(),
    // Argon2id hash; `null` = the campaign asks for no password.
    passwordHash: text('password_hash'),
    // One scene per campaign for now; several scenes only change which one this points to.
    activeSceneId: uuid('active_scene_id').references((): AnyPgColumn => scenes.id, {
      onDelete: 'set null',
    }),
    // A drawn cover is the pair; both null = never chosen (the mapper draws `defaultCoverOf`).
    coverDrawing: smallint('cover_drawing'),
    // The digit of a `chart-1..4` tone or a custom hex; the mapper turns the digit back into a number.
    coverTone: text('cover_tone'),
    // An image cover wins over the drawn one; a deleted asset falls back to the drawing.
    coverAssetId: uuid('cover_asset_id').references((): AnyPgColumn => assets.id, {
      onDelete: 'set null',
    }),
    // The 1:1 photo and the 3:1 banner; null (or a deleted asset) = the screens fall back to the cover.
    photoAssetId: uuid('photo_asset_id').references((): AnyPgColumn => assets.id, {
      onDelete: 'set null',
    }),
    bannerAssetId: uuid('banner_asset_id').references((): AnyPgColumn => assets.id, {
      onDelete: 'set null',
    }),
    // Only the values of the contract's `contentWarningDto`; the mapper reads them back through it.
    contentWarnings: text('content_warnings').array().notNull().default([]),
    tags: text('tags').array().notNull().default([]),
    // Table settings read on every token command: turning one off counts from the next command on.
    playersCreateTokens: boolean('players_create_tokens').notNull().default(false),
    playersDeleteTokens: boolean('players_delete_tokens').notNull().default(false),
    // Read when the combat rolls initiative; the formula is checked by the BO before it is saved.
    playersRollInitiative: boolean('players_roll_initiative').notNull().default(false),
    initiativeFormula: text('initiative_formula').notNull().default('1d20'),
    // The version of the table's characters: every character:* event counts it, apart from the
    // version of each grid (spec §5.5).
    charactersVersion: integer('characters_version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // The home lists the public tables newest first, up to a cap: an index walk, never a sort.
    index('campaigns_visibility_created_idx').on(table.visibility, table.createdAt.desc()),
    // Deleting a grid nulls this pointer: without it the FK action scans every campaign.
    index('campaigns_active_scene_idx')
      .on(table.activeSceneId)
      .where(sql`${table.activeSceneId} IS NOT NULL`),
    check('campaigns_cover_tone_value', sql`${table.coverTone} ~ '^([1-4]|#[0-9a-f]{6})$'`),
  ],
);

export type CampaignPo = typeof campaigns.$inferSelect;
export type NewCampaignPo = typeof campaigns.$inferInsert;
