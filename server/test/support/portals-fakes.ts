import type { PortalsDao, RankedPortalPo } from '../../src/modules/portals/portals.dao';
import type { NewPortalPo, PortalContentPo, PortalPo } from '../../src/modules/portals/portals.po';
import type { PortalTransactionRunner } from '../../src/modules/portals/portals.service';
import type { CrossingTransactionRunner } from '../../src/modules/portals/portal-crossing.service';
import type { AssetsDaoFake } from './assets-fakes';
import { towerStairsPo } from './portals-factories';
import type { ScenesDaoFake } from './scenes-fakes';
import type { TokensDaoFake } from './tokens-fakes';
import type { WallsDaoFake } from './walls-fakes';

/** In-memory portal pairs of every scene, filtered by scene like the real DAO; `rows` is the
 *  creation order, and so the rank. Writes go to `journal` ('save'), shared with the scenes fake,
 *  so a spec reads the whole order of a command.
 *
 *  Example: `const portals = new PortalsDaoFake(scenes.journal, [towerStairsPo()])` */
export class PortalsDaoFake implements Pick<
  PortalsDao,
  | 'insert'
  | 'listOfScene'
  | 'countOfScene'
  | 'findInScene'
  | 'sceneRankOf'
  | 'update'
  | 'setHidden'
  | 'delete'
> {
  /** The rank of each grid among the grids of its table (`sceneRankOf`); unset = 0. */
  readonly sceneRanks = new Map<string, number>();

  constructor(
    private readonly journal: string[],
    readonly rows: PortalPo[] = [],
  ) {}

  async insert(row: NewPortalPo): Promise<PortalPo> {
    this.journal.push('save');
    const saved = towerStairsPo({ ...row, id: `portal-${this.rows.length + 1}` });
    this.rows.push(saved);
    return saved;
  }

  async listOfScene(sceneId: string): Promise<PortalPo[]> {
    return this.rows.filter((row) => row.sceneId === sceneId);
  }

  async countOfScene(sceneId: string): Promise<number> {
    return (await this.listOfScene(sceneId)).length;
  }

  async findInScene(sceneId: string, portalId: string): Promise<RankedPortalPo | null> {
    const ofScene = await this.listOfScene(sceneId);
    const rank = ofScene.findIndex(({ id }) => id === portalId);
    const row = ofScene[rank];
    return row ? { ...row, rank } : null;
  }

  async sceneRankOf(sceneId: string): Promise<number> {
    return this.sceneRanks.get(sceneId) ?? 0;
  }

  async update(
    sceneId: string,
    portalId: string,
    content: PortalContentPo,
  ): Promise<PortalPo | null> {
    return this.patch(sceneId, portalId, content);
  }

  async setHidden(sceneId: string, portalId: string, hidden: boolean): Promise<PortalPo | null> {
    return this.patch(sceneId, portalId, { hidden });
  }

  async delete(sceneId: string, portalId: string): Promise<boolean> {
    this.journal.push('save');
    const index = this.indexOf(sceneId, portalId);
    if (index < 0) return false;
    this.rows.splice(index, 1);
    return true;
  }

  private patch(sceneId: string, portalId: string, change: Partial<PortalPo>): PortalPo | null {
    this.journal.push('save');
    const index = this.indexOf(sceneId, portalId);
    const found = this.rows[index];
    if (!found) return null;
    const saved = { ...found, ...change };
    this.rows[index] = saved;
    return saved;
  }

  private indexOf(sceneId: string, portalId: string): number {
    return this.rows.findIndex((row) => row.id === portalId && row.sceneId === sceneId);
  }
}

/** Runs the work on the fakes and writes 'commit' to the shared journal once it resolves.
 *
 *  Example: `transaction: new PortalTransactionRunnerFake(scenes, portals, assets).run` */
export class PortalTransactionRunnerFake {
  constructor(
    private readonly scenes: ScenesDaoFake,
    private readonly portals: PortalsDaoFake,
    private readonly assets: AssetsDaoFake,
  ) {}

  readonly run: PortalTransactionRunner = async (work) => {
    const daos = { scenes: this.scenes, portals: this.portals, assets: this.assets };
    const result = await work(daos);
    this.scenes.journal.push('commit');
    return result;
  };
}

/** The transaction of a crossing over the fakes; like `PortalTransactionRunnerFake`, 'commit' goes
 *  to the shared journal only when the work resolves.
 *
 *  Example: `transaction: new CrossingTransactionRunnerFake(scenes, portals, tokens, walls).run` */
export class CrossingTransactionRunnerFake {
  constructor(
    private readonly scenes: ScenesDaoFake,
    private readonly portals: PortalsDaoFake,
    private readonly tokens: TokensDaoFake,
    private readonly walls: WallsDaoFake,
  ) {}

  readonly run: CrossingTransactionRunner = async (work) => {
    const { scenes, portals, tokens, walls } = this;
    const result = await work({ scenes, portals, tokens, walls });
    this.scenes.journal.push('commit');
    return result;
  };
}
