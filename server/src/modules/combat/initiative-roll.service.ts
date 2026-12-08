import type { CombatDto, RollInitiativeCommandDto } from '@lorkarium/contracts';
import { INITIATIVE_FORMULA_DEFAULT } from '@lorkarium/game-core';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import type { CampaignsDao } from '../campaigns/campaigns.dao';
import { toCampaignAccessBo } from '../campaigns/campaigns.mapper';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import { gridEventBase, inLockedGrid, type LockedGrid } from '../scenes/locked-scene';
import type { ScenesDao } from '../scenes/scenes.dao';
import { controlVeilOf, cutsOf, type TokenVeil } from '../tokens/token-veil.mapper';
import { withSeersOf } from '../tokens/token-veil';
import type { TokenControlPo, TokensDao } from '../tokens/tokens.dao';
import { combatEventSeenBy } from './combat-veil.mapper';
import type { CombatDao, CombatRow } from './combat.dao';
import { toCombatDto, toCombatState } from './combat.mapper';
import type { InitiativeDicePort, PreparedInitiativeRoll } from './initiative-dice.port';
import {
  InitiativeRollBo,
  type InitiativeLabels,
  type PlannedInitiativeRoll,
} from './initiative-roll.bo';

export type RollInitiative = Omit<RollInitiativeCommandDto, 'actionId' | 'campaignId'>;

/** The DAOs a transaction hands out, bound to the open `tx`. */
export type InitiativeRollDaos = Readonly<{
  scenes: Pick<ScenesDao, 'lockInCampaign' | 'bumpVersion'>;
  tokens: Pick<
    TokensDao,
    'controlOfScene' | 'veilOfScene' | 'magicSeersOfScene' | 'findManyInScene'
  >;
  combat: Pick<CombatDao, 'findOfScene' | 'setInitiative'>;
}>;

export type InitiativeRollTransactionRunner = <T>(
  work: (daos: InitiativeRollDaos) => Promise<T>,
) => Promise<T>;

export type InitiativeRollServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: InitiativeRollTransactionRunner;
  dice: InitiativeDicePort;
  publisher: Pick<BoardPublisherPort, 'combatUpdated'>;
  /** The table formula, read on each command: a change counts on the next roll. */
  initiativeRules: Pick<CampaignsDao, 'initiativeRulesOf'>;
  clock: ClockPort;
}>;

/** The roll has no window of its own: the server throws the dice in a fixed box. */
const INITIATIVE_ROLL_ASPECT = 16 / 9;

type Rolled = Readonly<{
  rolls: readonly PreparedInitiativeRoll[];
  combat: CombatDto;
  veil: TokenVeil;
}>;

type Locked = LockedGrid<InitiativeRollDaos>;

/** Who asks for which rolls, with the access and the table formula read before the lock. */
type RollAsked = Readonly<{
  userId: string;
  campaignId: string;
  access: CampaignAccessBo;
  formula: string;
  command: RollInitiative;
}>;

/** `combat:rollInitiative`: the server rolls the table formula plus each modifier and saves the
 *  totals, so no total is forged and no roll goes out without its initiative saved. The dice are
 *  thrown inside the grid lock; the rolls and one `combat:updated` go out after the commit.
 *
 *  Example: `await initiativeRolls.roll(user.id, campaignId, { rolls: [{ combatantId, modifier: '5' }] })` */
export class InitiativeRollService {
  constructor(private readonly deps: InitiativeRollServiceDeps) {}

  async roll(userId: string, campaignId: string, command: RollInitiative): Promise<number> {
    const access = await this.accessOf(userId, campaignId);
    const formula = await this.formulaOf(campaignId);
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedGrid(this.deps.transaction, address, (locked) =>
      this.rollIn(locked, { userId, campaignId, access, formula, command }),
    );
    // After the commit: a refused or failed command never shows a roll.
    for (const roll of saved.value.rolls) await roll.publish();
    const { combat, veil } = saved.value;
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), combat };
    this.deps.publisher.combatUpdated(event, cutsOf(event, veil, combatEventSeenBy));
    return saved.version;
  }

  // Every item is decided before the first die rolls; every total is checked before any save.
  private async rollIn(locked: Locked, asked: RollAsked): Promise<Rolled> {
    const { tokens, row, bo } = await this.combatIn(locked, asked.access, asked.formula);
    const labels = await labelsOf(locked, row, tokens, asked.command);
    const planned = bo.plan(asked.command.rolls, labels);
    const rolls = await this.prepare(asked.userId, asked.campaignId, planned);
    const values = planned.map(({ combatantId }, index) =>
      bo.initiativeOf(combatantId, rolls[index]?.total ?? Number.NaN),
    );
    for (const [index, { combatantId }] of planned.entries()) {
      await locked.daos.combat.setInitiative(combatantId, values[index] ?? null);
    }
    const veil = await withSeersOf(locked.daos, locked.scene.id, controlVeilOf(tokens));
    return { rolls, combat: await combatOf(locked), veil };
  }

  // One roll after the other: the physics of each takes ~15 ms a wave, inside the lock.
  private async prepare(
    userId: string,
    campaignId: string,
    planned: readonly PlannedInitiativeRoll[],
  ): Promise<PreparedInitiativeRoll[]> {
    const rolls: PreparedInitiativeRoll[] = [];
    for (const { expression, label, visibility } of planned) {
      const parts = [{ label: null, expression }];
      const request = { campaignId, label, parts, visibility, aspect: INITIATIVE_ROLL_ASPECT };
      rolls.push(await this.deps.dice.prepare(userId, request));
    }
    return rolls;
  }

  private async combatIn(
    { daos, scene }: Locked,
    access: CampaignAccessBo,
    formula: string,
  ): Promise<
    Readonly<{ tokens: TokenControlPo[]; row: CombatRow | undefined; bo: InitiativeRollBo }>
  > {
    const tokens = await daos.tokens.controlOfScene(scene.id);
    const row = await daos.combat.findOfScene(scene.id);
    const controllers = new Map(tokens.map((token) => [token.tokenId, token.controllerIds]));
    const state = row ? toCombatState(row, (tokenId) => controllers.get(tokenId) ?? []) : null;
    return { tokens, row, bo: new InitiativeRollBo(access, state, formula) };
  }

  private async formulaOf(campaignId: string): Promise<string> {
    const rules = await this.deps.initiativeRules.initiativeRulesOf(campaignId);
    return rules?.formula ?? INITIATIVE_FORMULA_DEFAULT;
  }

  private async accessOf(userId: string, campaignId: string): Promise<CampaignAccessBo> {
    const membership = await this.deps.members.findMembership(campaignId, userId);
    const access = toCampaignAccessBo(campaignId, userId, membership);
    access.requireMember();
    return access;
  }
}

// Only the asked entries are named; a hidden token never names a public roll (the BO filters).
async function labelsOf(
  { daos, scene }: Locked,
  row: CombatRow | undefined,
  tokens: readonly TokenControlPo[],
  command: RollInitiative,
): Promise<InitiativeLabels> {
  const asked = new Set(command.rolls.map(({ combatantId }) => combatantId));
  const combatants = (row?.combatants ?? []).filter(({ id }) => asked.has(id));
  const entryNames = new Map(combatants.map(({ id, name }) => [id, name]));
  const tokenIds = combatants.flatMap((combatant) => combatant.tokenIds);
  const named = await daos.tokens.findManyInScene(scene.id, tokenIds);
  const hidden = new Set(tokens.filter((token) => token.hidden).map(({ tokenId }) => tokenId));
  const labelTokens = named.map(({ token }) => ({
    tokenId: token.id,
    name: token.name,
    hidden: hidden.has(token.id),
  }));
  return { entryNames, tokens: labelTokens };
}

async function combatOf({ daos, scene }: Locked): Promise<CombatDto> {
  const row = await daos.combat.findOfScene(scene.id);
  if (!row) throw new Error(`the combat of scene ${scene.id} vanished inside its own transaction`);
  return toCombatDto(row);
}
