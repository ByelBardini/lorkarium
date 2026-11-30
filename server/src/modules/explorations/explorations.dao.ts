import { and, asc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '../../database/transaction';
import { scenes } from '../scenes/scenes.po';
import {
  sceneExplorations,
  type NewSceneExplorationPo,
  type SceneExplorationPo,
} from './explorations.po';

/** The explored memory of each player on each grid. Every read and write filters by the grid; the
 *  snapshot's read also by the table, so a grid of another table reads nothing (§2.6). */
export class ExplorationsDao {
  constructor(private readonly db: DatabaseExecutor) {}

  /** Every player's memory of the grid, if the grid is of `campaignId`; ordered by player. */
  async listOfScene(campaignId: string, sceneId: string): Promise<SceneExplorationPo[]> {
    return this.db
      .select(getTableColumns(sceneExplorations))
      .from(sceneExplorations)
      .innerJoin(scenes, eq(scenes.id, sceneExplorations.sceneId))
      .where(and(eq(sceneExplorations.sceneId, sceneId), eq(scenes.campaignId, campaignId)))
      .orderBy(asc(sceneExplorations.userId));
  }

  /** The player's row, locked until the transaction ends; `empty` is inserted first when there is
   *  none, so two first explorations of one player wait for each other instead of one overwriting
   *  the other. Call it on the `tx` DAO.
   *
   *  Example: `const row = await new ExplorationsDao(tx).findForUpdate(toExplorationPo(sceneId, biaId, exploredMapOf(20, 12)))` */
  async findForUpdate(empty: NewSceneExplorationPo): Promise<SceneExplorationPo> {
    await this.db.insert(sceneExplorations).values(empty).onConflictDoNothing();
    const [row] = await this.db
      .select()
      .from(sceneExplorations)
      .where(this.ofPlayer(empty.sceneId, empty.userId))
      .for('update');
    if (!row)
      throw new Error(
        `no explored row of user ${empty.userId} on grid ${empty.sceneId} after inserting it`,
      );
    return row;
  }

  async upsert(row: NewSceneExplorationPo): Promise<void> {
    const { width, height, bits } = row;
    await this.db
      .insert(sceneExplorations)
      .values(row)
      .onConflictDoUpdate({
        target: [sceneExplorations.sceneId, sceneExplorations.userId],
        set: { width, height, bits, updatedAt: sql`now()` },
      });
  }

  /** Erases the memory of one player of the grid, or of every player with `null`; how many rows
   *  went. */
  async deleteOfScene(sceneId: string, userId: string | null): Promise<number> {
    const where =
      userId === null ? eq(sceneExplorations.sceneId, sceneId) : this.ofPlayer(sceneId, userId);
    const gone = await this.db
      .delete(sceneExplorations)
      .where(where)
      .returning({ userId: sceneExplorations.userId });
    return gone.length;
  }

  private ofPlayer(sceneId: string, userId: string): SQL | undefined {
    return and(eq(sceneExplorations.sceneId, sceneId), eq(sceneExplorations.userId, userId));
  }
}
