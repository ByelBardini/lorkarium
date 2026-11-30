import {
  boolean,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { assets } from '../assets/assets.po';
import { campaigns } from '../campaigns/campaigns.po';
import { sceneFolders } from '../library/scene-folders.po';
import { sceneVisibility } from './scene-visibility.po';

// What the scene hides from players: nothing (off), past each token's sight (dark), or only
// behind walls (daylight).
export const sceneVision = pgEnum('scene_vision', ['off', 'dark', 'daylight']);

export { sceneVisibility };

export const scenes = pgTable(
  'scenes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default('Cena 1'),
    widthCells: integer('width_cells').notNull().default(20),
    heightCells: integer('height_cells').notNull().default(12),
    // numeric keeps "1,5 m" exact; the mapper turns the string into a number.
    cellDistance: numeric('cell_distance', { precision: 6, scale: 2 }).notNull().default('1.5'),
    cellUnit: text('cell_unit').notNull().default('m'),
    gridVisible: boolean('grid_visible').notNull().default(true),
    gridOpacity: integer('grid_opacity').notNull().default(30),
    // The image stretched over the whole scene; losing the asset only takes the background away.
    backgroundAssetId: uuid('background_asset_id').references(() => assets.id, {
      onDelete: 'set null',
    }),
    visionMode: sceneVision('vision_mode').notNull().default('off'),
    // The token falls where it is dropped; only the client's gesture reads it (docs/context/tokens.md).
    freeMovement: boolean('free_movement').notNull().default(false),
    // What each player already saw stays dimmed instead of black (docs/context/board.md).
    rememberExplored: boolean('remember_explored').notNull().default(true),
    visibility: sceneVisibility('visibility').notNull().default('private'),
    folderId: uuid('folder_id'),
    // The board state version (spec §5.5): persisted, so it survives a server restart.
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('scenes_campaign_id_idx').on(table.campaignId),
    // Target of the composite FKs that keep a reference to a scene inside its campaign.
    uniqueIndex('scenes_campaign_id_id_unique').on(table.campaignId, table.id),
    // The migration narrows it to SET NULL ("folder_id"): deleting a folder never touches
    // campaign_id, and a folder of another campaign is refused.
    foreignKey({
      name: 'scenes_folder_fk',
      columns: [table.campaignId, table.folderId],
      foreignColumns: [sceneFolders.campaignId, sceneFolders.id],
    }).onDelete('set null'),
  ],
);

export type ScenePo = typeof scenes.$inferSelect;
export type NewScenePo = typeof scenes.$inferInsert;
export type SceneGridPo = Pick<
  ScenePo,
  'widthCells' | 'heightCells' | 'cellDistance' | 'cellUnit' | 'gridVisible' | 'gridOpacity'
>;
/** What the library edits on a scene: an absent key stays. */
export type SceneLibraryChangesPo = Partial<Pick<ScenePo, 'name' | 'folderId' | 'visibility'>>;
/** What `scene:configure` saves: the grid, the background, the vision, the movement mode and
 *  whether what was seen is remembered. */
export type SceneConfigPo = SceneGridPo &
  Pick<ScenePo, 'backgroundAssetId' | 'visionMode' | 'freeMovement' | 'rememberExplored'>;
