import { and, asc, count, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { sceneRowsCopySql } from '../../database/copy-rows';
import type { DatabaseExecutor } from '../../database/transaction';
import { scenes } from '../scenes/scenes.po';
import { portals, type NewPortalPo, type PortalContentPo, type PortalPo } from './portals.po';

/** A pair with its rank on the plan: how many pairs of its scene were born before it, from 0. */
export type RankedPortalPo = PortalPo & Readonly<{ rank: number }>;

// Spelled out with the table name: a select from one table drops the qualifier of its columns.
const RANK_IN_SCENE = sql<number>`${sql.raw(
  `(select count(*)::int from portals as earlier where earlier.scene_id = "portals"."scene_id" and (earlier.created_at, earlier.id) < ("portals"."created_at", "portals"."id"))`,
)}`;

/** Portal pairs of a scene. Every read and write filters by the scene, so an id from another grid
 *  or table finds and touches nothing (§2.6): `null` (or `false`) says so. */
export class PortalsDao {
  constructor(private readonly db: DatabaseExecutor) {}

  /** Copies every pair (a hidden one stays hidden) of `fromSceneId` into `toSceneId`, with new ids
   *  and in the same order (the duplicate of a grid): `created_at` is copied, and it is the order.
   *
   *  Example: `await new PortalsDao(tx).copyScene(source.id, copy.id)` */
  async copyScene(fromSceneId: string, toSceneId: string): Promise<void> {
    const copy = { table: portals, sceneId: portals.sceneId, order: portals.createdAt };
    await this.db.execute(sceneRowsCopySql(copy, fromSceneId, toSceneId));
  }

  /** Example: `await portals.insert({ sceneId, name: null, color: 'violet', aCol: 3, … })` */
  async insert(row: NewPortalPo): Promise<PortalPo> {
    const [saved] = await this.db.insert(portals).values(row).returning();
    if (!saved) throw new Error(`insert into portals returned no row for scene ${row.sceneId}`);
    return saved;
  }

  /** The pairs of the scene, oldest first (`created_at`, then `id`).
   *
   *  Example: `await portals.listOfScene(sceneId)` */
  async listOfScene(sceneId: string): Promise<PortalPo[]> {
    return this.db
      .select()
      .from(portals)
      .where(eq(portals.sceneId, sceneId))
      .orderBy(asc(portals.createdAt), asc(portals.id));
  }

  /** The pair with its rank, in the same query: what `PlanLimitsBo.requireEditable('portals', …)`
   *  reads.
   *
   *  Example: `await portals.findInScene(sceneId, portalId) // null: not in this scene` */
  async findInScene(sceneId: string, portalId: string): Promise<RankedPortalPo | null> {
    const [row] = await this.db
      .select({ portal: portals, rank: RANK_IN_SCENE })
      .from(portals)
      .where(this.oneInScene(sceneId, portalId));
    return row ? { ...row.portal, rank: row.rank } : null;
  }

  /** How many grids of the scene's table were born before it, by `(created_at, id)`, from 0: its
   *  rank on the plan (`scenes`), read on a change of the pairs' settings.
   *
   *  Example: `await portals.sceneRankOf(sceneId) // 3: the 4th grid of the table` */
  async sceneRankOf(sceneId: string): Promise<number> {
    const self = alias(scenes, 'self');
    const older = sql`(${scenes.createdAt}, ${scenes.id}) < (${self.createdAt}, ${self.id})`;
    const [row] = await this.db
      .select({ total: count() })
      .from(scenes)
      .innerJoin(self, eq(self.id, sceneId))
      .where(and(eq(scenes.campaignId, self.campaignId), older));
    return row?.total ?? 0;
  }

  /** How many pairs the scene has: the ceiling check of a create, without reading them.
   *
   *  Example: `await portals.countOfScene(sceneId) // 2` */
  async countOfScene(sceneId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(portals)
      .where(eq(portals.sceneId, sceneId));
    return row?.total ?? 0;
  }

  /** Replaces the whole content of the pair, never its scene nor `hidden`.
   *
   *  Example: `await portals.update(sceneId, portalId, content) // null: not in this scene` */
  async update(
    sceneId: string,
    portalId: string,
    content: PortalContentPo,
  ): Promise<PortalPo | null> {
    return this.write(sceneId, portalId, content);
  }

  /** Example: `await portals.setHidden(sceneId, portalId, true) // null: not in this scene` */
  async setHidden(sceneId: string, portalId: string, hidden: boolean): Promise<PortalPo | null> {
    return this.write(sceneId, portalId, { hidden });
  }

  /** Whether the pair was in the scene, and so is gone.
   *
   *  Example: `await portals.delete(sceneId, portalId) // false: not in this scene` */
  async delete(sceneId: string, portalId: string): Promise<boolean> {
    const gone = await this.db
      .delete(portals)
      .where(this.oneInScene(sceneId, portalId))
      .returning({ id: portals.id });
    return gone.length > 0;
  }

  private async write(
    sceneId: string,
    portalId: string,
    changes: Partial<PortalContentPo & Pick<PortalPo, 'hidden'>>,
  ): Promise<PortalPo | null> {
    const [saved] = await this.db
      .update(portals)
      .set(changes)
      .where(this.oneInScene(sceneId, portalId))
      .returning();
    return saved ?? null;
  }

  private oneInScene(sceneId: string, portalId: string) {
    return and(eq(portals.sceneId, sceneId), eq(portals.id, portalId));
  }
}
