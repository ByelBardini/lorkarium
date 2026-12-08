import { controlVeilOf, cutsOf, pausesSeenBy, type TokenVeil } from '../tokens/token-veil.mapper';
import {
  pauseEnteringOf,
  withPatrolPauses,
  type EnteringPauses,
} from '../tokens/token-patrol-pause';
import { publishVeiledLights, withSeersOf } from '../tokens/token-veil';
import { combatEventSeenBy, turnChangedSeenBy } from './combat-veil.mapper';
import type {
  BeginRoundsCommandDto,
  EndCombatCommandDto,
  AddCombatantsCommandDto,
  CombatDto,
  CombatStartedDto,
  CombatUpdatedDto,
  ConditionChangeDto,
  MoveInTieCommandDto,
  RegroupTokensCommandDto,
  RemoveCombatantCommandDto,
  RenameCombatantCommandDto,
  SetInitiativeCommandDto,
  StartCombatCommandDto,
  TurnCommandDto,
} from '@lorkarium/contracts';
import type { TurnState } from '@lorkarium/game-core';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import type { CampaignsDao } from '../campaigns/campaigns.dao';
import { toCampaignAccessBo } from '../campaigns/campaigns.mapper';
import type { CharacterPublisherPort } from '../characters/character-publisher.port';
import type { CharactersDao } from '../characters/characters.dao';
import {
  inLockedGridWithCharacters,
  requireCharactersLock,
} from '../characters/locked-characters-grid';
import type { ConditionsDao } from '../conditions/conditions.dao';
import type { BoardPublisherPort, GridEvent } from '../scenes/board-publisher.port';
import { gridEventBase, type SavedInScene } from '../scenes/locked-scene';
import type { ScenesDao } from '../scenes/scenes.dao';
import type { ScenePo } from '../scenes/scenes.po';
import { publishCharactersChange } from '../tokens/character-writes';
import { charactersIn } from '../tokens/linked-token';
import type { TokenControlPo, TokensDao } from '../tokens/tokens.dao';
import type { CombatMoment } from '../round-cycles/combat-cycles.bo';
import {
  publishCombatCycles,
  type CombatCycleDaos,
  type CombatCyclesSynced,
} from '../round-cycles/combat-cycles.service';
import { cyclesIn, lockTableIfCycles, turnedRow } from './combat-cycles-sync';
import { changeOf, holdersOf, holdersToTick, tickConditions } from './combat-ticks';
import type { RoundCyclePublisherPort } from '../round-cycles/round-cycle-publisher.port';
import { CombatBo, openingTurnOf, type InitiativeRule } from './combat.bo';
import { CombatRosterBo, type RosterChange } from './combat-roster.bo';
import type { CombatDao, CombatRow } from './combat.dao';
import { toCombatDto, toCombatState } from './combat.mapper';

type Envelope = 'actionId' | 'campaignId';
export type StartCombat = Omit<StartCombatCommandDto, Envelope>;
export type EndCombat = Omit<EndCombatCommandDto, Envelope>;
export type AddCombatants = Omit<AddCombatantsCommandDto, Envelope>;
export type RemoveCombatant = Omit<RemoveCombatantCommandDto, Envelope>;
export type RegroupTokens = Omit<RegroupTokensCommandDto, Envelope>;
export type RenameCombatant = Omit<RenameCombatantCommandDto, Envelope>;
export type MoveInTie = Omit<MoveInTieCommandDto, Envelope>;
export type SetInitiative = Omit<SetInitiativeCommandDto, Envelope>;
export type TurnCommand = Omit<TurnCommandDto, Envelope>;
export type BeginRounds = Omit<BeginRoundsCommandDto, Envelope>;

/** The DAOs a transaction hands out, bound to the open `tx`. */
export type CombatWriteDaos = Readonly<{
  scenes: Pick<ScenesDao, 'lockInCampaign' | 'bumpVersion'>;
  tokens: Pick<TokensDao, 'controlOfScene' | 'veilOfScene' | 'magicSeersOfScene' | 'patrols'>;
  combat: Pick<
    CombatDao,
    | 'start'
    | 'findOfScene'
    | 'addCombatants'
    | 'linkMany'
    | 'unlinkTokens'
    | 'removeCombatants'
    | 'rename'
    | 'setInitiative'
    | 'setTieOrders'
    | 'setTurn'
    | 'setPhase'
    | 'end'
  >;
  conditions: Pick<ConditionsDao, 'listOfHolders' | 'decrementRemaining' | 'deleteActive'>;
  /** A linked token's conditions live on its character: its lock, version and reread. */
  characters: Pick<CharactersDao, 'lockVersion' | 'bumpVersion' | 'findManyInCampaign'>;
  /** The round cycles of the combat enter, leave and turn with it (spec §3.16). */
  roundCycles: CombatCycleDaos['roundCycles'];
}>;

export type CombatTransactionRunner = <T>(
  work: (daos: CombatWriteDaos) => Promise<T>,
) => Promise<T>;

export type CombatServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: CombatTransactionRunner;
  publisher: BoardPublisherPort;
  /** Where the conditions a turn counts down on a character are told: the character, whole. */
  characterPublisher: CharacterPublisherPort;
  /** The cycles' list after a combat command changed them, and the announced phases. */
  roundCyclePublisher: RoundCyclePublisherPort;
  /** Whether the players roll their own initiative, read on each command: a change counts next. */
  initiativeRules: Pick<CampaignsDao, 'initiativeRulesOf'>;
  clock: ClockPort;
}>;

/** What a combat command sees inside its transaction. */
type InCombat = Readonly<{
  daos: CombatWriteDaos;
  scene: ScenePo;
  /** The tokens of the scene and who controls each: no bar, no other column of the token. */
  tokens: readonly TokenControlPo[];
  row: CombatRow | undefined;
  bo: CombatBo;
  roster: CombatRosterBo;
  /** The hidden tokens of the scene: the events cut them for who may not see them. */
  veil: TokenVeil;
}>;

/** What a combat transaction saved, with the veil of the scene it read. */
type Veiled<Saved> = Saved & Readonly<{ veil: TokenVeil }>;

/** The cycles a combat command synced and the table stream version they took. */
type CyclesSaved = Readonly<{ version: number | null; synced: CombatCyclesSynced | null }>;

type CombatSaved<T> = Veiled<SavedInScene<T>> & Readonly<{ cycles: CyclesSaved }>;

type TurnChange = Readonly<{ combat: CombatDto; conditionChanges: ConditionChangeDto[] }>;

/** The combat of each grid (spec §3.5): every command locks the grid it names, decides by the rule, saves,
 *  bumps the version and, after the commit, publishes. Turns and the conditions that count down at
 *  the end of a turn go out together, in one version.
 *
 *  Example: `await combatService.nextTurn(user.id, campaignId, { fromCombatantId })` */
export class CombatService {
  constructor(private readonly deps: CombatServiceDeps) {}

  /** The tokens that enter pause their patrols where they are now (`patrolPauses`). With the
   *  players rolling their own initiative, the combat opens rolling it, with nobody on turn. */
  async start(userId: string, campaignId: string, command: StartCombat): Promise<number> {
    const now = this.deps.clock.now();
    const rule = await this.initiativeRuleOf(campaignId);
    const saved = await this.inCombat(
      { userId, campaignId, sceneId: command.sceneId, moment: 'start' },
      async ({ daos, scene, tokens, roster }) => {
        const entries = roster.start(command.entries, idsOf(tokens));
        const started = await daos.combat.start(scene.id, entries);
        await daos.combat.setPhase(started.combat.id, openingTurnOf(started.combatants, rule));
        const paused = await pauseEnteringOf(daos, scene.id, entryTokenIdsOf(entries), now);
        return { combat: await combatOf(daos, scene), paused };
      },
    );
    const { combat, paused } = saved.value;
    const base = gridEventBase(campaignId, saved, this.deps.clock);
    const event = withPatrolPauses({ ...base, combat }, paused.patrolPauses);
    this.deps.publisher.combatStarted(event, cutsOf(event, saved.veil, STARTED_SEEN_BY));
    publishVeiledLights(this.deps.publisher, base, paused.lights);
    this.publishCycles(campaignId, saved);
    return saved.version;
  }

  async end(userId: string, campaignId: string, command: EndCombat = {}): Promise<number> {
    const where = { userId, campaignId, sceneId: command.sceneId, moment: 'end' } as const;
    const saved = await this.inCombat(where, async ({ daos, bo }) => {
      await daos.combat.end(bo.end().id);
    });
    this.deps.publisher.combatEnded(gridEventBase(campaignId, saved, this.deps.clock));
    this.publishCycles(campaignId, saved);
    return saved.version;
  }

  /** The tokens that enter pause their patrols where they are now (`patrolPauses`). */
  addCombatants(userId: string, campaignId: string, command: AddCombatants): Promise<number> {
    const now = this.deps.clock.now();
    return this.updated(
      userId,
      campaignId,
      command.sceneId,
      async ({ daos, scene, tokens, row, roster }) => {
        const entries = roster.addCombatants(command.entries, idsOf(tokens));
        await daos.combat.addCombatants(combatIdOf(row), entries);
        return pauseEnteringOf(daos, scene.id, entryTokenIdsOf(entries), now);
      },
    );
  }

  removeCombatant(userId: string, campaignId: string, command: RemoveCombatant): Promise<number> {
    return this.updated(userId, campaignId, command.sceneId, async ({ daos, row, roster }) => {
      const turn = roster.removeCombatant(command.combatantId);
      await daos.combat.removeCombatants(combatIdOf(row), [command.combatantId]);
      await saveTurn(daos, row, turn);
    });
  }

  regroupTokens(userId: string, campaignId: string, command: RegroupTokens): Promise<number> {
    return this.updated(
      userId,
      campaignId,
      command.sceneId,
      async ({ daos, tokens, row, roster }) => {
        const change = roster.regroup(command.tokenIds, command.target, idsOf(tokens));
        await applyRoster(daos, combatIdOf(row), change);
      },
    );
  }

  renameCombatant(userId: string, campaignId: string, command: RenameCombatant): Promise<number> {
    return this.updated(userId, campaignId, command.sceneId, async ({ daos, roster }) => {
      const name = roster.rename(command.combatantId, command.name);
      await daos.combat.rename(command.combatantId, name);
    });
  }

  moveInTie(userId: string, campaignId: string, command: MoveInTie): Promise<number> {
    return this.updated(userId, campaignId, command.sceneId, async ({ daos, bo, row }) => {
      const changes = bo.moveInTie(command.combatantId, command.direction);
      await daos.combat.setTieOrders(combatIdOf(row), changes);
    });
  }

  async setInitiative(userId: string, campaignId: string, command: SetInitiative): Promise<number> {
    const rule = await this.initiativeRuleOf(campaignId);
    return this.updated(userId, campaignId, command.sceneId, async ({ daos, bo }) => {
      const value = bo.setInitiative(command.combatantId, command.initiative, rule);
      await daos.combat.setInitiative(command.combatantId, value);
    });
  }

  /** The tokens of the entry that played count down their conditions; a linked token's are its
   *  character's (the characters are locked before the grid), which goes out whole as
   *  `character:changed`; `combat:turnChanged` carries only the unlinked tokens' changes. */
  async nextTurn(userId: string, campaignId: string, command: TurnCommand): Promise<number> {
    const access = await this.accessOf(userId, campaignId);
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedGridWithCharacters(
      this.deps.transaction,
      address,
      async (locked) => {
        const hasCycles = await lockTableIfCycles(locked, locked.daos, campaignId);
        const combatIn = await this.combatIn(locked, access);
        const { daos, row, bo, tokens, veil } = combatIn;
        const turn = bo.nextTurn(command.fromCombatantId);
        const ended = row?.combatants.find(({ id }) => id === turn.endedTurnOf);
        const { loose, characterIds } = holdersOf(tokens, ended?.tokenIds ?? []);
        if (characterIds.length > 0) requireCharactersLock(locked);
        await saveTurn(daos, row, turn);
        const holders = holdersToTick(loose, characterIds);
        const ticks = await tickConditions(daos, holders, row?.combat.round ?? turn.round);
        const conditionChanges = loose.map((tokenId) => changeOf(tokenId, ticks));
        const characters = await charactersIn(daos, campaignId, characterIds);
        const moment = turn.round > (row?.combat.round ?? turn.round) ? 'round' : 'roster';
        const turned = { ...combatIn, row: turnedRow(row, turn) };
        const synced = hasCycles ? await cyclesIn(locked, turned, moment) : null;
        const value = {
          combat: turnedCombat(row, turn),
          conditionChanges,
          characters,
          veil,
          synced,
        };
        return { value, grid: true, characters: characterIds.length > 0 || synced !== null };
      },
    );
    const { combat, conditionChanges, characters, veil, synced } = saved.value;
    const outlet = { publisher: this.deps.characterPublisher, clock: this.deps.clock };
    publishCharactersChange(outlet, campaignId, saved.characters, characters);
    if (saved.grid)
      this.publishTurn(campaignId, { ...saved.grid, value: { combat, conditionChanges }, veil });
    const cyclesOutlet = { publisher: this.deps.roundCyclePublisher, clock: this.deps.clock };
    const where = { campaignId, sceneId: saved.grid?.sceneId ?? '' };
    publishCombatCycles(cyclesOutlet, where, saved.characters, synced);
    return saved.version;
  }

  async previousTurn(userId: string, campaignId: string, command: TurnCommand): Promise<number> {
    const saved = await this.inCombat(
      { userId, campaignId, sceneId: command.sceneId, moment: 'roster' },
      async ({ daos, row, bo }) => {
        const turn = bo.previousTurn(command.fromCombatantId);
        await saveTurn(daos, row, turn);
        return { combat: turnedCombat(row, turn), conditionChanges: [] };
      },
    );
    this.publishTurn(campaignId, saved);
    this.publishCycles(campaignId, saved);
    return saved.version;
  }

  /** "Começar rodada 1" (master): the rolling ends and the turn goes to the first of the order;
   *  nobody ended a turn, so no condition counts down. */
  async beginRounds(userId: string, campaignId: string, command: BeginRounds): Promise<number> {
    const saved = await this.inCombat(
      { userId, campaignId, sceneId: command.sceneId, moment: 'roster' },
      async ({ daos, row, bo }) => {
        const turn = bo.beginRounds();
        await daos.combat.setPhase(combatIdOf(row), { rollingInitiative: false, ...turn });
        return { combat: turnedCombat(row, turn), conditionChanges: [] };
      },
    );
    this.publishTurn(campaignId, saved);
    this.publishCycles(campaignId, saved);
    return saved.version;
  }

  // A change to the combat that everyone sees as `combat:updated` (with the patrols it paused).
  private async updated(
    userId: string,
    campaignId: string,
    sceneId: string | undefined,
    work: (locked: InCombat) => Promise<EnteringPauses | void>,
  ): Promise<number> {
    const where = { userId, campaignId, sceneId, moment: 'roster' } as const;
    const saved = await this.inCombat(where, async (locked) => {
      const paused = (await work(locked)) ?? NO_PAUSES;
      return { combat: await combatOf(locked.daos, locked.scene), paused };
    });
    const { combat, paused } = saved.value;
    const base = gridEventBase(campaignId, saved, this.deps.clock);
    const event = withPatrolPauses({ ...base, combat }, paused.patrolPauses);
    this.deps.publisher.combatUpdated(event, cutsOf(event, saved.veil, UPDATED_SEEN_BY));
    publishVeiledLights(this.deps.publisher, base, paused.lights);
    this.publishCycles(campaignId, saved);
    return saved.version;
  }

  // Lock the grid → work → bring the combat's cycles in line (locking the table stream first,
  // by a rerun, only when they change). The end reads them before the combat goes.
  private async inCombat<T>(
    at: CombatAddress,
    work: (locked: InCombat) => Promise<T>,
  ): Promise<CombatSaved<T>> {
    const access = await this.accessOf(at.userId, at.campaignId);
    const address = { campaignId: at.campaignId, sceneId: at.sceneId, access };
    let veil: TokenVeil = { tokens: [] };
    const saved = await inLockedGridWithCharacters(
      this.deps.transaction,
      address,
      async (locked) => {
        const hasCycles = await lockTableIfCycles(locked, locked.daos, at.campaignId);
        const inCombat = await this.combatIn(locked, access);
        veil = inCombat.veil;
        const ending =
          hasCycles && at.moment === 'end' ? await cyclesIn(locked, inCombat, 'end') : null;
        const value = await work(inCombat);
        const later = hasCycles && at.moment !== 'end';
        const synced = later ? await cyclesIn(locked, inCombat, at.moment) : ending;
        return { value: { value, synced }, grid: true, characters: synced !== null };
      },
    );
    const grid = requireGridSaved(saved.grid);
    const cycles = { version: saved.characters, synced: saved.value.synced };
    return { value: saved.value.value, version: grid.version, sceneId: grid.sceneId, veil, cycles };
  }

  private publishCycles(campaignId: string, saved: CombatSaved<unknown>): void {
    const outlet = { publisher: this.deps.roundCyclePublisher, clock: this.deps.clock };
    const where = { campaignId, sceneId: saved.sceneId };
    publishCombatCycles(outlet, where, saved.cycles.version, saved.cycles.synced);
  }

  private async combatIn(
    { daos, scene }: Readonly<{ daos: CombatWriteDaos; scene: ScenePo }>,
    access: CampaignAccessBo,
  ): Promise<InCombat> {
    const tokens = await daos.tokens.controlOfScene(scene.id);
    const row = await daos.combat.findOfScene(scene.id);
    const state = row ? toCombatState(row, controllersIn(tokens)) : null;
    const bo = new CombatBo(access, state);
    const roster = new CombatRosterBo(access, state);
    const veil = await withSeersOf(daos, scene.id, controlVeilOf(tokens));
    return { daos, scene, tokens, row, bo, roster, veil };
  }

  private async initiativeRuleOf(campaignId: string): Promise<InitiativeRule> {
    const rules = await this.deps.initiativeRules.initiativeRulesOf(campaignId);
    return { playersRoll: rules?.playersRoll ?? false };
  }

  private async accessOf(userId: string, campaignId: string): Promise<CampaignAccessBo> {
    const membership = await this.deps.members.findMembership(campaignId, userId);
    const access = toCampaignAccessBo(campaignId, userId, membership);
    access.requireMember();
    return access;
  }

  private publishTurn(campaignId: string, saved: Veiled<SavedInScene<TurnChange>>): void {
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), ...saved.value };
    this.deps.publisher.combatTurnChanged(event, cutsOf(event, saved.veil, turnChangedSeenBy));
  }
}

const NO_PAUSES: EnteringPauses = { patrolPauses: [], lights: null };
const STARTED_SEEN_BY = pausesSeenBy<GridEvent<CombatStartedDto>>(combatEventSeenBy);
const UPDATED_SEEN_BY = pausesSeenBy<GridEvent<CombatUpdatedDto>>(combatEventSeenBy);

function entryTokenIdsOf(entries: readonly Readonly<{ tokenIds: readonly string[] }>[]): string[] {
  return entries.flatMap(({ tokenIds }) => tokenIds);
}

function controllersIn(tokens: readonly TokenControlPo[]): (tokenId: string) => readonly string[] {
  return (tokenId) => tokens.find((token) => token.tokenId === tokenId)?.controllerIds ?? [];
}

function idsOf(tokens: readonly TokenControlPo[]): string[] {
  return tokens.map(({ tokenId }) => tokenId);
}

// The combat as saved by `saveTurn`, without reading it again: only the turn changed. A turn
// moves only once the rolling is over, so the phase is always the rounds'.
function turnedCombat(row: CombatRow | undefined, turn: TurnState): CombatDto {
  if (!row) throw new Error('the combat rule let a turn through without a combat');
  const { round, currentId: currentCombatantId } = turn;
  const combat = { ...row.combat, round, currentCombatantId, rollingInitiative: false };
  return toCombatDto({ ...row, combat });
}

function combatIdOf(row: CombatRow | undefined): string {
  if (!row) throw new Error('the combat rule let a command through without a combat');
  return row.combat.id;
}

// Unlink first, so a token split into an entry of its own is not first linked and then unlinked.
async function applyRoster(
  daos: CombatWriteDaos,
  combatId: string,
  change: RosterChange,
): Promise<void> {
  await daos.combat.unlinkTokens(change.unlink);
  await daos.combat.removeCombatants(combatId, change.remove);
  await daos.combat.addCombatants(combatId, change.create);
  await daos.combat.linkMany(change.link);
  if (change.turn) await daos.combat.setTurn(combatId, change.turn.round, change.turn.currentId);
}

async function saveTurn(
  daos: CombatWriteDaos,
  row: CombatRow | undefined,
  turn: TurnState,
): Promise<void> {
  await daos.combat.setTurn(combatIdOf(row), turn.round, turn.currentId);
}

async function combatOf(daos: CombatWriteDaos, scene: ScenePo): Promise<CombatDto> {
  const row = await daos.combat.findOfScene(scene.id);
  if (!row) throw new Error(`the combat of scene ${scene.id} vanished inside its own transaction`);
  return toCombatDto(row);
}

/** Who runs a combat command, where, and what it does to the combat's cycles. */
type CombatAddress = Readonly<{
  userId: string;
  campaignId: string;
  sceneId: string | undefined;
  moment: CombatMoment;
}>;

function requireGridSaved<T>(grid: T | null): T {
  if (grid) return grid;
  throw new Error('a combat command saved without bumping its grid');
}
