import type { Database } from '../../database/database';
import { runInTransaction } from '../../database/transaction';
import type { MembershipReader } from '../campaigns/cached-memberships';
import { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { ScenesDao } from '../scenes/scenes.dao';
import type { ExplorationPublisher } from './exploration-publisher.port';
import { ExplorationsDao } from './explorations.dao';
import { ExplorationsService } from './explorations.service';

export type ExplorationsModuleOptions = Readonly<{
  db: Database;
  /** Shared by the board modules: the memberships remembered by the campaigns module. */
  members: MembershipReader;
  publisher: ExplorationPublisher;
}>;

export type ExplorationsModule = Readonly<{ service: ExplorationsService }>;

/** Wires the explored memory; its edge is the board gateway (`fog:*`), and the board snapshot
 *  reads `exploredOfScene` from this same service.
 *
 *  Example: `const explorations = createExplorationsModule({ db, members, publisher }).service` */
export function createExplorationsModule(options: ExplorationsModuleOptions): ExplorationsModule {
  const { db, members, publisher } = options;
  const service = new ExplorationsService({
    members,
    transaction: (work) =>
      runInTransaction(db, (tx) =>
        work({
          scenes: new ScenesDao(tx),
          // The seat of the player being erased is read fresh, not from the remembered ones.
          members: new CampaignMembersDao(tx),
          explorations: new ExplorationsDao(tx),
        }),
      ),
    explorations: new ExplorationsDao(db),
    publisher,
  });
  return { service };
}
