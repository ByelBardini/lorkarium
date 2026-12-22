import { PORTALS_PER_SCENE_MAX } from '@lorkarium/contracts';
import type { Database } from '../../database/database';
import { runInTransaction } from '../../database/transaction';
import { AssetsDao } from '../assets/assets.dao';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import { ScenesDao } from '../scenes/scenes.dao';
import { TokensDao } from '../tokens/tokens.dao';
import type { SceneWallsService } from '../walls/scene-walls.service';
import { WallsDao } from '../walls/walls.dao';
import { PortalCrossingService, type CrossingTransactionRunner } from './portal-crossing.service';
import { PortalsDao } from './portals.dao';
import { PortalsService, type PortalTransactionRunner } from './portals.service';

export type PortalsModuleOptions = Readonly<{
  db: Database;
  /** Shared by the board modules: the memberships remembered by the campaigns module. */
  members: MembershipReader;
  publisher: BoardPublisherPort;
  clock: ClockPort;
  /** The one the walls module forgets: another instance would cross by walls long gone. */
  sceneWalls: SceneWallsService;
}>;

export type PortalsModule = Readonly<{ service: PortalsService; crossing: PortalCrossingService }>;

/** Wires the portals module; its edge is the board gateway, which receives both services.
 *
 *  Example: `const { service, crossing } = createPortalsModule({ ...shared, sceneWalls })` */
export function createPortalsModule(options: PortalsModuleOptions): PortalsModule {
  const { db, members, publisher, clock, sceneWalls } = options;
  const configuration: PortalTransactionRunner = (work) =>
    runInTransaction(db, (tx) =>
      work({ scenes: new ScenesDao(tx), portals: new PortalsDao(tx), assets: new AssetsDao(tx) }),
    );
  const passage: CrossingTransactionRunner = (work) =>
    runInTransaction(db, (tx) =>
      work({
        scenes: new ScenesDao(tx),
        portals: new PortalsDao(tx),
        tokens: new TokensDao(tx),
        walls: new WallsDao(tx),
      }),
    );
  const shared = { members, publisher, clock };
  const limit = PORTALS_PER_SCENE_MAX;
  return {
    service: new PortalsService({ ...shared, transaction: configuration, limit }),
    crossing: new PortalCrossingService({ ...shared, transaction: passage, sceneWalls }),
  };
}
