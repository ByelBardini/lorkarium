import type { Database } from '../../database/database';
import { runInTransaction } from '../../database/transaction';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import { CampaignsDao } from '../campaigns/campaigns.dao';
import type { CharacterPublisherPort } from '../characters/character-publisher.port';
import { CharactersDao } from '../characters/characters.dao';
import { ConditionsDao } from '../conditions/conditions.dao';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import type { RoundCyclePublisherPort } from '../round-cycles/round-cycle-publisher.port';
import { RoundCyclesDao } from '../round-cycles/round-cycles.dao';
import { ScenesDao } from '../scenes/scenes.dao';
import { TokensDao } from '../tokens/tokens.dao';
import { CombatDao } from './combat.dao';
import { CombatService, type CombatTransactionRunner } from './combat.service';
import type { InitiativeDicePort } from './initiative-dice.port';
import {
  InitiativeRollService,
  type InitiativeRollTransactionRunner,
} from './initiative-roll.service';

export type CombatModuleOptions = Readonly<{
  db: Database;
  /** Shared by the board modules: the memberships remembered by the campaigns module. */
  members: MembershipReader;
  publisher: BoardPublisherPort;
  /** The conditions a turn counts down on a character go out with it. */
  characterPublisher: CharacterPublisherPort;
  /** The cycles a combat command changes, and the phases it announces. */
  roundCyclePublisher: RoundCyclePublisherPort;
  /** The dice the server rolls the initiative with (the dice module's two-step roll). */
  initiativeDice: InitiativeDicePort;
  clock: ClockPort;
}>;

export type CombatModule = Readonly<{
  service: CombatService;
  initiativeRoll: InitiativeRollService;
}>;

/** Wires the combat module; its edge is the board gateway, which receives this service.
 *
 *  Example: `const combat = createCombatModule({ db, members, publisher, characterPublisher, clock })` */
export function createCombatModule(options: CombatModuleOptions): CombatModule {
  const transaction: CombatTransactionRunner = (work) =>
    runInTransaction(options.db, (tx) =>
      work({
        scenes: new ScenesDao(tx),
        tokens: new TokensDao(tx),
        combat: new CombatDao(tx),
        conditions: new ConditionsDao(tx),
        characters: new CharactersDao(tx),
        roundCycles: new RoundCyclesDao(tx),
      }),
    );
  const { members } = options;
  const { publisher, characterPublisher, roundCyclePublisher, clock } = options;
  // Read outside the combat's transaction: the rule is the table's, not the grid's.
  const initiativeRules = new CampaignsDao(options.db);
  const deps = {
    members,
    transaction,
    publisher,
    characterPublisher,
    roundCyclePublisher,
    initiativeRules,
    clock,
  };
  return {
    service: new CombatService(deps),
    initiativeRoll: initiativeRollOf(options, initiativeRules),
  };
}

function initiativeRollOf(
  options: CombatModuleOptions,
  initiativeRules: CampaignsDao,
): InitiativeRollService {
  const transaction: InitiativeRollTransactionRunner = (work) =>
    runInTransaction(options.db, (tx) =>
      work({ scenes: new ScenesDao(tx), tokens: new TokensDao(tx), combat: new CombatDao(tx) }),
    );
  const { members, publisher, clock, initiativeDice: dice } = options;
  const deps = { members, transaction, dice, publisher, initiativeRules, clock };
  return new InitiativeRollService(deps);
}
