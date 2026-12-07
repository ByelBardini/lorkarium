import type { FastifyInstance } from 'fastify';
import type { Database } from '../../database/database';
import { runInTransaction, type DatabaseExecutor } from '../../database/transaction';
import { AssetsDao } from '../assets/assets.dao';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import { CampaignsDao } from '../campaigns/campaigns.dao';
import type { CustomDicePublisherPort } from './custom-dice-publisher.port';
import { CustomDiceDao } from './custom-dice.dao';
import { customDiceRoutes } from './custom-dice.routes';
import { CustomDiceService, type CustomDiceDaos } from './custom-dice.service';

export type CustomDiceModuleOptions = Readonly<{
  db: Database;
  /** The memberships remembered by the campaigns module. */
  members: MembershipReader;
  publisher: CustomDicePublisherPort;
  clock: ClockPort;
}>;

export type CustomDiceModule = Readonly<{
  service: CustomDiceService;
  plugin: (app: FastifyInstance) => Promise<void>;
}>;

/** Wires the custom dice catalog: DAOs, service and the HTTP edge. Needs `app.authGuards`.
 *
 *  Example: `await app.register(createCustomDiceModule({ db, members, publisher, clock }).plugin, { prefix: '/api' })` */
export function createCustomDiceModule(options: CustomDiceModuleOptions): CustomDiceModule {
  const { db, members, publisher, clock } = options;
  const service = new CustomDiceService({
    members,
    read: daosOf(db),
    transaction: (work) => runInTransaction(db, (tx) => work(daosOf(tx))),
    publisher,
    clock,
  });
  return { service, plugin: customDiceRoutes(service) };
}

function daosOf(executor: DatabaseExecutor): CustomDiceDaos {
  return {
    campaigns: new CampaignsDao(executor),
    dice: new CustomDiceDao(executor),
    assets: new AssetsDao(executor),
  };
}
