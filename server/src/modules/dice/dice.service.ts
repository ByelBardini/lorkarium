import type { DiceRollCommandDto, DiceRolledDto } from '@lorkarium/contracts';
import {
  continueDiceRoll,
  countNaturalTwenties,
  customDieResolverOf,
  startDiceRoll,
  type CustomDieResolver,
  type DiceRollResult,
  type DieRequest,
} from '@lorkarium/game-core';
import type { ClockPort } from '../auth/clock.port';
import type { MembershipReader } from '../campaigns/cached-memberships';
import type { CampaignsDao } from '../campaigns/campaigns.dao';
import { CampaignNotFoundError } from '../campaigns/campaigns.error';
import { memberAccessOf } from '../campaigns/member-access';
import { effectiveLimitsOf } from '../plans/plan-limits.bo';
import type { ProfilesDao } from '../profiles/profiles.dao';
import type { DiceChoiceService } from './dice-choice.service';
import type { DiceCustomCatalog, DiceCustomCatalogPort } from './dice-custom-catalog.port';
import type { DicePhysicsPort } from './dice-physics.port';
import type { DicePublisherPort } from './dice-publisher.port';
import type { DiceStatsPort } from './dice-stats.port';
import type { DiceRandomPort } from './dice-random.port';
import {
  DiceWavesBo,
  NO_CUSTOM_DICE,
  audienceOf,
  customTermsOf,
  requireKnownCustomDice,
  requireReadableDice,
  revealDelayOf,
  type DiceAudience,
} from './dice-roll.bo';
import { toDiceAppearanceDto, toDiceRolledDto, toDiceRolledSecretlyDto } from './dice.mapper';

export type DiceServiceDeps = Readonly<{
  members: MembershipReader;
  /** The table owner's plan, read on every roll: it caps the modeled dice. */
  tables: Pick<CampaignsDao, 'findOwnerPlan'>;
  profiles: Pick<ProfilesDao, 'findById'>;
  /** The table's custom dice and symbols, read on every roll that names one. */
  customDice: DiceCustomCatalogPort;
  physics: DicePhysicsPort;
  random: DiceRandomPort;
  publisher: DicePublisherPort;
  /** Holds the mixed faces of each roll until chosen, and closes the roller's previous one. */
  choices: Pick<DiceChoiceService, 'hold'>;
  /** The roll and natural-20 counters of the account, added before the roll goes out. */
  stats: DiceStatsPort;
  clock: ClockPort;
  newId: () => string;
}>;

type ThrownRoll = Readonly<{ result: DiceRollResult; waves: DiceWavesBo }>;

/** What the roller hears back in the ack: the roll as `dice:rolled` has it, without the throw. */
export type DiceRollOutcome = Readonly<
  Pick<
    DiceRolledDto,
    'rollId' | 'parts' | 'total' | 'settlesInMs' | 'customDice' | 'customSymbols' | 'choice'
  >
>;

/** The roll of the table: ephemeral, so it moves no version; only the account counters are kept. */
export class DiceService {
  constructor(private readonly deps: DiceServiceDeps) {}

  /** Rolls for a member (never a spectator): the physics throws up to the table plan's modeled
   *  dice per roll (10 on free, 20 above; never refused), crypto draws the rest, every explosion or reroll is a new wave 300 ms after the previous one
   *  settles, and the event goes to the table or, masters-only, to the masters and the roller
   *  with a notice without the result to everyone else. The roller gets the result back too (a
   *  masters-only roll included: they see it anyway).
   *
   *  Example: `const { rollId, total } = await diceService.roll(user.id, command)` */
  async roll(userId: string, command: DiceRollCommandDto): Promise<DiceRollOutcome> {
    const access = await memberAccessOf(this.deps.members, command.campaignId, userId);
    const maxModels = await this.maxModelsOf(command, userId);
    const catalog = await this.readableCatalogOf(command);
    const resolve = customDieResolverOf(catalog.dice);
    const { result, waves } = this.throwAll(command, maxModels, resolve);
    const profile = await this.deps.profiles.findById(userId);
    // Persist before publishing (spec §5.5): a secret roll counts too, the roller threw it.
    await this.deps.stats.addRoll(userId, countNaturalTwenties(result));
    const event = toDiceRolledDto({
      rollId: this.deps.newId(),
      rollerId: userId,
      command,
      result,
      appearance: toDiceAppearanceDto(userId, profile),
      models: waves.modelsOf(),
      indices: waves.indicesOf(),
      settlesInMs: revealDelayOf(waves.modelsOf()),
      at: this.deps.clock.now().toISOString(),
      catalog,
    });
    const audience = audienceOf(command.visibility, userId, access.isMaster());
    // Held before it goes out: the roller may answer the event at once.
    this.deps.choices.hold(event, audience);
    this.publish(event, audience);
    return ackOf(event);
  }

  // The pieces must read before the catalog is asked for; a roll of common dice reads nothing.
  private async readableCatalogOf(command: DiceRollCommandDto): Promise<DiceCustomCatalog> {
    const expressions = command.parts.map((part) => part.expression);
    requireReadableDice(expressions);
    const terms = customTermsOf(expressions);
    if (terms.length === 0) return NO_CUSTOM_DICE;
    const { campaignId } = command;
    const [dice, symbols] = await Promise.all([
      this.deps.customDice.listOf(campaignId),
      this.deps.customDice.symbolsOf(campaignId),
    ]);
    requireKnownCustomDice(terms, customDieResolverOf(dice));
    return { dice, symbols };
  }

  // Read from the database on every roll, never the socket's identity: a plan changed in the
  // backoffice counts at once.
  private async maxModelsOf(command: DiceRollCommandDto, userId: string): Promise<number> {
    const { campaignId } = command;
    const owner = await this.deps.tables.findOwnerPlan(campaignId);
    if (!owner) throw new CampaignNotFoundError({ campaignId, userId });
    return effectiveLimitsOf(owner).maxDiceModelsPerRoll;
  }

  private throwAll(
    command: DiceRollCommandDto,
    maxModels: number,
    resolve: CustomDieResolver,
  ): ThrownRoll {
    const expressions = command.parts.map((part) => part.expression);
    const waves = new DiceWavesBo(maxModels);
    let step = startDiceRoll(expressions, resolve);
    while (step.kind === 'pending') {
      step = continueDiceRoll(step.state, this.throwWave(waves, step.requests, command.aspect));
    }
    return { result: step.result, waves };
  }

  private throwWave(waves: DiceWavesBo, requests: DieRequest[], aspect: number): number[] {
    const plans = waves.planOf(requests);
    const kinds = plans.flat();
    const startMs = waves.nextStartMs();
    const thrown =
      kinds.length === 0 ? [] : this.deps.physics.throw({ kinds, aspect, startMs }).models;
    const faces = requests
      .filter((_, index) => plans[index]?.length === 0)
      .map((request) => this.deps.random.face(request.sides));
    return waves.land(requests, plans, thrown, faces);
  }

  private publish(event: DiceRolledDto, audience: DiceAudience): void {
    this.deps.publisher.rolled(event, audience);
    if (audience.kind === 'masters') {
      this.deps.publisher.rolledSecretly(toDiceRolledSecretlyDto(event), audience);
    }
  }
}

// A roll of common dice answers as before custom dice existed: no empty copies nor choice.
function ackOf(event: DiceRolledDto): DiceRollOutcome {
  const { rollId, parts, total, settlesInMs, customDice, customSymbols, choice } = event;
  const ack = { rollId, parts, total, settlesInMs };
  return customDice === undefined ? ack : { ...ack, customDice, customSymbols, choice };
}
