import {
  customType,
  index,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../auth/users.po';
import { scenes } from '../scenes/scenes.po';

// drizzle-orm 0.45 has no bytea column; the game-core map reads a Uint8Array, never a Buffer.
const exploredBits = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (bits) => Buffer.from(bits),
  fromDriver: (stored) => Uint8Array.from(stored),
});

export const sceneExplorations = pgTable(
  'scene_explorations',
  {
    sceneId: uuid('scene_id')
      .notNull()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // In subcells, the size of the scene when the map was saved: a resized scene is cropped on read.
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bits: exploredBits('bits').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.sceneId, table.userId] }),
    // The key leads by scene: deleting an account would scan every grid's memory without this.
    index('scene_explorations_user_id_idx').on(table.userId),
  ],
);

export type SceneExplorationPo = typeof sceneExplorations.$inferSelect;
export type NewSceneExplorationPo = typeof sceneExplorations.$inferInsert;
