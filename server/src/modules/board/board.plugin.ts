import type { Database } from '../../database/database';
import { runInSnapshot } from '../../database/transaction';
import type { Realtime, RealtimeSocket } from '../../realtime/realtime-server';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import { CombatDao } from '../combat/combat.dao';
import { ConditionsDao } from '../conditions/conditions.dao';
import { DrawingsDao } from '../drawings/drawings.dao';
import { EffectAreasDao } from '../effect-areas/effect-areas.dao';
import type { ExplorationsService } from '../explorations/explorations.service';
import { LightsDao } from '../lights/lights.dao';
import { PortalsDao } from '../portals/portals.dao';
import { ScenesDao } from '../scenes/scenes.dao';
import type { ScenesService } from '../scenes/scenes.service';
import { TokensDao } from '../tokens/tokens.dao';
import { WallsDao } from '../walls/walls.dao';
import { createBoardGateway, type BoardGatewayDeps } from './board.gateway';
import { BoardService, type BoardSnapshotRunner } from './board.service';
import type { FastifyBaseLogger } from 'fastify';

export type BoardModuleOptions = Readonly<{
  db: Database;
  /** Shared by the board modules: the memberships remembered by the campaigns module. */
  members: MembershipReader;
  scenes: Pick<ScenesService, 'configure'>;
  sceneWatch: BoardGatewayDeps['sceneWatch'];
  sceneActivation: BoardGatewayDeps['sceneActivation'];
  tokens: BoardGatewayDeps['tokens'];
  tokenBatch: BoardGatewayDeps['tokenBatch'];
  tokenAppearance: BoardGatewayDeps['tokenAppearance'];
  tokenForm: BoardGatewayDeps['tokenForm'];
  tokenVisibility: BoardGatewayDeps['tokenVisibility'];
  tokenLink: BoardGatewayDeps['tokenLink'];
  tokenPatrol: BoardGatewayDeps['tokenPatrol'];
  tokenStack: BoardGatewayDeps['tokenStack'];
  characters: BoardGatewayDeps['characters'];
  pings: BoardGatewayDeps['pings'];
  /** The `fog:*` commands and the memory the snapshot carries. */
  explorations: Pick<ExplorationsService, 'explore' | 'reset' | 'exploredOfScene'>;
  conditions: BoardGatewayDeps['conditions'];
  conditionCatalog: BoardGatewayDeps['conditionCatalog'];
  roundCycles: BoardGatewayDeps['roundCycles'];
  sheetBars: BoardGatewayDeps['sheetBars'];
  combat: BoardGatewayDeps['combat'];
  initiativeRoll: BoardGatewayDeps['initiativeRoll'];
  diceRate: BoardGatewayDeps['diceRate'];
  drawings: BoardGatewayDeps['drawings'];
  effectAreas: BoardGatewayDeps['effectAreas'];
  walls: BoardGatewayDeps['walls'];
  lights: BoardGatewayDeps['lights'];
  portals: BoardGatewayDeps['portals'];
  clock: ClockPort;
  realtime: Pick<Realtime, 'reauthenticate'>;
  rate: BoardGatewayDeps['rate'];
  queue: BoardGatewayDeps['queue'];
  log: FastifyBaseLogger;
}>;

export type BoardModule = Readonly<{ gateway: (socket: RealtimeSocket) => void }>;

/** Wires the board: the snapshot service and the Socket.IO edge of every board module.
 *
 *  Example: `realtime.onConnection(createBoardModule(options).gateway)` */
export function createBoardModule(options: BoardModuleOptions): BoardModule {
  const { db, scenes, tokens, tokenBatch, tokenAppearance, conditions, combat, drawings } = options;
  const { clock, effectAreas, walls, lights, portals } = options;
  const { realtime, rate, queue, log } = options;
  const { members, sceneWatch, sceneActivation, tokenLink, pings, conditionCatalog } = options;
  const { tokenVisibility, tokenForm, tokenPatrol, sheetBars, characters, roundCycles } = options;
  const { explorations, initiativeRoll, diceRate, tokenStack } = options;
  const snapshot: BoardSnapshotRunner = (work) =>
    runInSnapshot(db, (tx) =>
      work({
        scenes: new ScenesDao(tx),
        tokens: new TokensDao(tx),
        conditions: new ConditionsDao(tx),
        combat: new CombatDao(tx),
        drawings: new DrawingsDao(tx),
        effectAreas: new EffectAreasDao(tx),
        walls: new WallsDao(tx),
        lights: new LightsDao(tx),
        portals: new PortalsDao(tx),
      }),
    );
  const board = new BoardService({ members, snapshot, explorations, clock });
  const gateway = createBoardGateway({
    board,
    scenes,
    sceneWatch,
    sceneActivation,
    tokens,
    tokenBatch,
    tokenAppearance,
    tokenForm,
    tokenVisibility,
    tokenLink,
    tokenPatrol,
    tokenStack,
    characters,
    pings,
    explorations,
    conditions,
    conditionCatalog,
    roundCycles,
    sheetBars,
    combat,
    initiativeRoll,
    diceRate,
    drawings,
    effectAreas,
    walls,
    lights,
    portals,
    realtime,
    rate,
    queue,
    log,
  });
  return { gateway };
}
