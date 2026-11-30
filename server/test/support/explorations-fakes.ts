import type { ExploredOfUserDto } from '@lorkarium/contracts';
import type { ExplorationsDao } from '../../src/modules/explorations/explorations.dao';
import type {
  NewSceneExplorationPo,
  SceneExplorationPo,
} from '../../src/modules/explorations/explorations.po';
import type {
  ExplorationWriteDaos,
  ExplorationsService,
  ExplorationsServiceDeps,
} from '../../src/modules/explorations/explorations.service';
import type { CampaignMembersDaoFake } from './campaigns-fakes';
import type { ScenesDaoFake } from './scenes-fakes';

const SAVED_AT = new Date('2026-11-29T12:00:00Z');

type ExploredGrid = Parameters<ExplorationsService['exploredOfScene']>[1];

/** The explored rows in memory, by grid and player; `failing` makes every write throw. Writes
 *  `lockExplored`, `saveExplored` and `deleteExplored` to the journal it shares.
 *
 *  Example: `const dao = new ExplorationsDaoFake(scenes.journal); dao.rows // [row]` */
export class ExplorationsDaoFake implements Pick<
  ExplorationsDao,
  'listOfScene' | 'findForUpdate' | 'upsert' | 'deleteOfScene'
> {
  failing = false;

  constructor(
    private readonly journal: string[],
    private readonly scenes: ScenesDaoFake,
    readonly rows: SceneExplorationPo[] = [],
  ) {}

  async listOfScene(campaignId: string, sceneId: string): Promise<SceneExplorationPo[]> {
    const ofTable = this.scenes.rows.some((s) => s.id === sceneId && s.campaignId === campaignId);
    return ofTable ? this.rows.filter((row) => row.sceneId === sceneId) : [];
  }

  async findForUpdate(empty: NewSceneExplorationPo): Promise<SceneExplorationPo> {
    this.journal.push('lockExplored');
    const found = this.rowOf(empty.sceneId, empty.userId);
    if (found) return { ...found };
    this.rows.push(savedRow(empty));
    return savedRow(empty);
  }

  async upsert(row: NewSceneExplorationPo): Promise<void> {
    this.journal.push('saveExplored');
    if (this.failing) throw new Error(`database down saving ${row.userId} on ${row.sceneId}`);
    const kept = this.rows.filter((each) => each !== this.rowOf(row.sceneId, row.userId));
    this.rows.splice(0, this.rows.length, ...kept, savedRow(row));
  }

  async deleteOfScene(sceneId: string, userId: string | null): Promise<number> {
    this.journal.push('deleteExplored');
    if (this.failing) throw new Error(`database down erasing ${String(userId)} on ${sceneId}`);
    const gone = (row: SceneExplorationPo): boolean =>
      row.sceneId === sceneId && (userId === null || row.userId === userId);
    const kept = this.rows.filter((row) => !gone(row));
    const count = this.rows.length - kept.length;
    this.rows.splice(0, this.rows.length, ...kept);
    return count;
  }

  private rowOf(sceneId: string, userId: string): SceneExplorationPo | undefined {
    return this.rows.find((row) => row.sceneId === sceneId && row.userId === userId);
  }
}

function savedRow(row: NewSceneExplorationPo): SceneExplorationPo {
  return { ...row, bits: row.bits.slice(), updatedAt: SAVED_AT };
}

/** Runs the work with the fakes as the `tx` DAOs and writes `commit` once it returned.
 *
 *  Example: `new ExplorationTransactionFake(scenes, members, explorations).run` */
export class ExplorationTransactionFake {
  constructor(
    private readonly scenes: ScenesDaoFake,
    private readonly members: CampaignMembersDaoFake,
    private readonly explorations: ExplorationsDaoFake,
  ) {}

  readonly run: ExplorationsServiceDeps['transaction'] = async (work) => {
    const daos: ExplorationWriteDaos = {
      scenes: this.scenes,
      members: this.members,
      explorations: this.explorations,
    };
    const result = await work(daos);
    this.scenes.journal.push('commit');
    return result;
  };
}

/** The memory the board snapshot reads, per grid; `asked` keeps each grid it was asked for.
 *
 *  Example: `const explored = new ExploredOfSceneFake({ [sceneId]: [{ userId, runs }] })` */
export class ExploredOfSceneFake implements Pick<ExplorationsService, 'exploredOfScene'> {
  readonly asked: Array<Readonly<{ campaignId: string; grid: ExploredGrid }>> = [];

  constructor(private readonly bySceneId: Readonly<Record<string, ExploredOfUserDto[]>> = {}) {}

  async exploredOfScene(campaignId: string, grid: ExploredGrid): Promise<ExploredOfUserDto[]> {
    this.asked.push({ campaignId, grid });
    return this.bySceneId[grid.id] ?? [];
  }
}
