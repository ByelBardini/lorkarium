import { ImagePresentationService } from './image-presentation.service';
import { DocumentsDao } from '../documents/documents.dao';
import { LibraryMapsDao } from '../library-maps/library-maps.dao';
import { SheetTemplatesDao } from '../sheets/sheet-templates.dao';
import { SheetsDao } from '../sheets/sheets.dao';
import { randomUUID } from 'node:crypto';
import { runInSnapshot } from '../../database/transaction';
import { AssetsDao } from '../assets/assets.dao';
import { LibraryImagesDao } from './library-images.dao';
import { ImagePresentationsDao } from './image-presentations.dao';
import {
  LibraryImageService,
  type LibraryImageDaos,
  type LibraryImageServiceDeps,
} from './library-image.service';
import { libraryImageRoutes } from './library-image.routes';
import { SCENE_FOLDER_DEPTH_MAX } from '@lorkarium/contracts';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../../database/database';
import { runInTransaction } from '../../database/transaction';
import type { ClockPort } from '../auth/clock.port';
import { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { CampaignsDao } from '../campaigns/campaigns.dao';
import { DrawingsDao } from '../drawings/drawings.dao';
import { EffectAreasDao } from '../effect-areas/effect-areas.dao';
import { LightsDao } from '../lights/lights.dao';
import { PortalsDao } from '../portals/portals.dao';
import { TokensDao } from '../tokens/tokens.dao';
import { WallsDao } from '../walls/walls.dao';
import { ScenesDao } from '../scenes/scenes.dao';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import type { SceneAudiencePort } from '../scenes/scene-audience.port';
import type { LibraryPublisherPort } from './library-publisher.port';
import { libraryRoutes } from './library.routes';
import { SceneImportService, type SceneImportTransactionRunner } from './scene-import.service';
import { LibraryService, type LibraryTransactionRunner } from './library.service';
import { SceneFoldersDao } from './scene-folders.dao';

export type LibraryModuleOptions = Readonly<{
  db: Database;
  publisher: LibraryPublisherPort;
  /** Takes who lost a grid (hidden, deleted) out of its rooms. */
  audience: SceneAudiencePort;
  /** Tells a renamed grid's rooms its new name (`scene:updated`). */
  grids: Pick<BoardPublisherPort, 'sceneUpdated'>;
  clock: ClockPort;
}>;

export type LibraryModule = Readonly<{ plugin: (app: FastifyInstance) => Promise<void> }>;

/** Wires the scene library: DAOs, the service and the HTTP edge. Needs `app.authGuards`.
 *
 *  Example: `const library = createLibraryModule({ db, publisher, audience, grids, clock }); await app.register(library.plugin, { prefix: '/api' })` */
export function createLibraryModule(options: LibraryModuleOptions): LibraryModule {
  const { db, publisher, audience, grids, clock } = options;
  const transaction: LibraryTransactionRunner = (work) =>
    runInTransaction(db, (tx) =>
      work({
        documents: new DocumentsDao(tx),
        sheetTemplates: new SheetTemplatesDao(tx),
        sheets: new SheetsDao(tx),
        images: new LibraryImagesDao(tx),
        maps: new LibraryMapsDao(tx),
        campaigns: new CampaignsDao(tx),
        folders: new SceneFoldersDao(tx),
        scenes: new ScenesDao(tx),
        tokens: new TokensDao(tx),
        walls: new WallsDao(tx),
        lights: new LightsDao(tx),
        portals: new PortalsDao(tx),
        drawings: new DrawingsDao(tx),
        effectAreas: new EffectAreasDao(tx),
      }),
    );
  const read = {
    campaigns: new CampaignsDao(db),
    folders: new SceneFoldersDao(db),
    scenes: new ScenesDao(db),
  };
  const members = new CampaignMembersDao(db);
  const maxFolderDepth = SCENE_FOLDER_DEPTH_MAX;
  const service = new LibraryService({
    members,
    read,
    transaction,
    publisher,
    audience,
    grids,
    clock,
    maxFolderDepth,
  });
  const importTransaction: SceneImportTransactionRunner = (work) =>
    runInTransaction(db, (tx) =>
      work({
        campaigns: new CampaignsDao(tx),
        folders: new SceneFoldersDao(tx),
        scenes: new ScenesDao(tx),
        assets: new AssetsDao(tx),
        walls: new WallsDao(tx),
        lights: new LightsDao(tx),
        tokens: new TokensDao(tx),
      }),
    );
  const imports = new SceneImportService({
    members,
    transaction: importTransaction,
    publisher,
    clock,
    maxFolderDepth,
  });
  const imageDeps: LibraryImageServiceDeps = {
    read: libraryImageDaos(db),
    transaction: (work) => runInTransaction(db, (tx) => work(libraryImageDaos(tx))),
    snapshot: (work) => runInSnapshot(db, (tx) => work(libraryImageDaos(tx))),
    clock,
    newId: randomUUID,
    publisher,
    maxFolderDepth,
  };
  const images = new LibraryImageService(imageDeps);
  const presentations = new ImagePresentationService(imageDeps);
  return {
    plugin: async (app) => {
      await libraryRoutes(service, imports)(app);
      await libraryImageRoutes(images, presentations)(app);
    },
  };
}

export function libraryImageDaos(
  executor: import('../../database/transaction').DatabaseExecutor,
): LibraryImageDaos {
  return {
    documents: new DocumentsDao(executor),
    sheetTemplates: new SheetTemplatesDao(executor),
    sheets: new SheetsDao(executor),
    campaigns: new CampaignsDao(executor),
    members: new CampaignMembersDao(executor),
    assets: new AssetsDao(executor),
    images: new LibraryImagesDao(executor),
    maps: new LibraryMapsDao(executor),
    presentations: new ImagePresentationsDao(executor),
    folders: new SceneFoldersDao(executor),
    scenes: new ScenesDao(executor),
  };
}
