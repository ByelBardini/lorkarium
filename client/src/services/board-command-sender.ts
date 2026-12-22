import {
  PLAN_LIMIT_CODE,
  TOKEN_BLOCKER_LIMIT_CODE,
  TOKEN_LIMIT_CODE,
  TOKEN_PATROL_LIMIT_CODE,
  TOKEN_PATROL_NOT_FOUND_CODE,
  boardCommandAckDto,
  type ApiErrorDto,
} from '@lorkarium/contracts';
import type { PlanLimitFailure } from './api-call';
import type { RealtimeTransport } from './realtime-transport';

/** A refusal named by its code alone. */
export type BoardFailureCode =
  | 'forbidden'
  | 'not_found'
  | 'scene_not_found'
  | 'token_not_found'
  | 'token_limit'
  | 'token_blocker_limit'
  | 'token_patrol_not_found'
  | 'token_patrol_limit'
  | 'invalid_token_patrol'
  | 'out_of_scene'
  | 'drawing_not_found'
  | 'drawing_limit'
  | 'effect_area_not_found'
  | 'effect_area_limit'
  | 'wall_not_found'
  | 'wall_limit'
  | 'invalid_door'
  | 'door_locked'
  | 'wall_blocked'
  | 'light_not_found'
  | 'light_limit'
  | 'portal_not_found'
  | 'portal_limit'
  | 'not_on_portal'
  | 'portal_ends_overlap'
  | 'member_not_found'
  | 'character_not_found'
  | 'sheet_not_found'
  | 'character_already_placed'
  | 'token_not_linked'
  | 'no_free_cells'
  | 'stale_undo'
  | 'asset_not_found'
  | 'turn_changed'
  | 'combat_active'
  | 'combat_inactive'
  | 'initiative_already_set'
  | 'invalid_initiative'
  | 'rolling_initiative'
  | 'initiative_phase_over'
  | 'invalid_dice_expression'
  | 'name_taken'
  | 'invalid_stacks'
  | 'cycle_not_found'
  | 'cycle_limit'
  | 'cycle_not_active'
  | 'cycle_member_not_player'
  | 'cycle_holder_not_found'
  | 'exploration_off'
  | 'invalid'
  | 'rate_limited'
  | 'unauthenticated'
  | 'offline'
  | 'unexpected';

/** Why a board command was refused: a code, or the plan of the table that ran out (with the
 *  ceiling and the plan, for the sentence). */
export type BoardCommandFailure = BoardFailureCode | PlanLimitFailure;

/** `createdIds` only on a creating command (`createTokens`, `createDrawings`, `createEffectAreas`, `eraseWallSegment`,
 *  `createWalls`, `createLights`, `createPortal`): the ids the server gave, in the order sent. `retryAfterSeconds`
 *  only when the server said how long to wait (a bucket refusal). */
export type BoardCommandResult =
  | Readonly<{ ok: true; version: number; createdIds?: readonly string[] }>
  | Readonly<{ ok: false; failure: BoardCommandFailure; retryAfterSeconds?: number }>;

/** The raw ack of a command, or that none came in time (a command with an ack of its own). */
export type CommandAnswer =
  Readonly<{ answered: true; ack: unknown }> | Readonly<{ answered: false }>;

/** The grid a command acts on: the table and one of its scenes (the group grid or an open tab). */
export type BoardScope = Readonly<{ campaignId: string; sceneId: string }>;

/** A command of the table itself (a character's, the condition list's): no grid. A `BoardScope`
 *  is one too, its grid left out. */
export type TableScope = Readonly<{ campaignId: string }>;

// Same patience as the join: past this the command counts as lost.
const COMMAND_ACK_TIMEOUT_MS = 5000;

const FAILURE_BY_CODE: Readonly<Record<string, BoardFailureCode>> = {
  FORBIDDEN: 'forbidden',
  CAMPAIGN_NOT_FOUND: 'not_found',
  SCENE_NOT_FOUND: 'scene_not_found',
  TOKEN_NOT_FOUND: 'token_not_found',
  BAR_NOT_FOUND: 'token_not_found',
  TOKEN_FORM_NOT_FOUND: 'token_not_found',
  [TOKEN_LIMIT_CODE]: 'token_limit',
  [TOKEN_BLOCKER_LIMIT_CODE]: 'token_blocker_limit',
  [TOKEN_PATROL_NOT_FOUND_CODE]: 'token_patrol_not_found',
  [TOKEN_PATROL_LIMIT_CODE]: 'token_patrol_limit',
  // The route passed the DTO but never leaves the token's cell (the game-core VO refused it).
  INVALID_TOKEN_PATROL: 'invalid_token_patrol',
  OUT_OF_SCENE: 'out_of_scene',
  DRAWING_NOT_FOUND: 'drawing_not_found',
  DRAWING_LIMIT: 'drawing_limit',
  EFFECT_AREA_NOT_FOUND: 'effect_area_not_found',
  EFFECT_AREA_LIMIT: 'effect_area_limit',
  WALL_NOT_FOUND: 'wall_not_found',
  WALL_LIMIT: 'wall_limit',
  INVALID_DOOR: 'invalid_door',
  DOOR_LOCKED: 'door_locked',
  WALL_BLOCKED: 'wall_blocked',
  // Too heavy for the server to work out at once: the person sees "go slower", not a broken app.
  WALL_CHECKS_EXCEEDED: 'rate_limited',
  WALL_SEGMENT_NOT_FOUND: 'wall_not_found',
  LIGHT_NOT_FOUND: 'light_not_found',
  LIGHT_LIMIT: 'light_limit',
  PORTAL_NOT_FOUND: 'portal_not_found',
  PORTAL_LIMIT: 'portal_limit',
  NOT_ON_PORTAL: 'not_on_portal',
  PORTAL_ENDS_OVERLAP: 'portal_ends_overlap',
  MEMBER_NOT_FOUND: 'member_not_found',
  CHARACTER_NOT_FOUND: 'character_not_found',
  SHEET_NOT_FOUND: 'sheet_not_found',
  CHARACTER_ALREADY_PLACED: 'character_already_placed',
  TOKEN_NOT_LINKED: 'token_not_linked',
  NO_FREE_CELLS: 'no_free_cells',
  STALE_UNDO: 'stale_undo',
  ASSET_NOT_FOUND: 'asset_not_found',
  CONDITION_NOT_FOUND: 'token_not_found',
  CONDITION_NAME_TAKEN: 'name_taken',
  INVALID_STACKS: 'invalid_stacks',
  COMBATANT_NOT_FOUND: 'token_not_found',
  TURN_ALREADY_CHANGED: 'turn_changed',
  COMBAT_ALREADY_ACTIVE: 'combat_active',
  COMBAT_NOT_ACTIVE: 'combat_inactive',
  ROUND_CYCLE_NOT_FOUND: 'cycle_not_found',
  ROUND_CYCLE_PHASE_NOT_FOUND: 'cycle_not_found',
  ROUND_CYCLE_LIMIT: 'cycle_limit',
  ROUND_CYCLE_NOT_ACTIVE: 'cycle_not_active',
  ROUND_CYCLE_MEMBER_NOT_PLAYER: 'cycle_member_not_player',
  ROUND_CYCLE_HOLDER_NOT_FOUND: 'cycle_holder_not_found',
  EXPLORATION_OFF: 'exploration_off',
  INVALID_BODY: 'invalid',
  INVALID_CONTROLLER: 'invalid',
  RATE_LIMITED: 'rate_limited',
  INITIATIVE_ALREADY_SET: 'initiative_already_set',
  INVALID_INITIATIVE: 'invalid_initiative',
  ROLLING_INITIATIVE: 'rolling_initiative',
  INITIATIVE_PHASE_OVER: 'initiative_phase_over',
  INVALID_DICE_EXPRESSION: 'invalid_dice_expression',
  UNAUTHENTICATED: 'unauthenticated',
};

/** Sends one board command over the realtime transport and turns its ack into a result: a new
 *  action id per command, 5 s of patience (then `offline`), an ack outside the DTO is
 *  `unexpected`, and each refusal code becomes its failure. Never throws.
 *
 *  Example: `await new BoardCommandSender(transport, newActionId).send('token:moveMany', { campaignId, sceneId }, { moves })` */
export class BoardCommandSender {
  constructor(
    private readonly transport: RealtimeTransport,
    private readonly newActionId: () => string,
  ) {}

  async send(event: string, scope: BoardScope, fields: object): Promise<BoardCommandResult> {
    const answer = await this.ask(event, scope, fields);
    return answer.answered ? resultOf(answer.ack) : { ok: false, failure: 'offline' };
  }

  /** Sends one command and hands back its ack unread, for a command whose ack has its own DTO.
   *
   *  Example: `const answer = await sender.ask('token:addPlayers', scope, { center })` */
  async ask(event: string, scope: BoardScope, fields: object): Promise<CommandAnswer> {
    const { campaignId, sceneId } = scope;
    return this.emitCommand(event, {
      actionId: this.newActionId(),
      campaignId,
      sceneId,
      ...fields,
    });
  }

  /** Sends a command of the table itself (a character's), which names no grid: the strict DTO
   *  of such a command refuses a `sceneId`.
   *
   *  Example: `await sender.sendToTable('character:update', campaignId, { characterId, changes })` */
  async sendToTable(
    event: string,
    campaignId: string,
    fields: object,
  ): Promise<BoardCommandResult> {
    const answer = await this.askTable(event, campaignId, fields);
    return answer.answered ? resultOf(answer.ack) : { ok: false, failure: 'offline' };
  }

  /** `ask` for a command of the table itself: its ack unread, and no `sceneId`.
   *
   *  Example: `const answer = await sender.askTable('condition:usage', campaignId, { conditionId })` */
  askTable(event: string, campaignId: string, fields: object): Promise<CommandAnswer> {
    return this.emitCommand(event, { actionId: this.newActionId(), campaignId, ...fields });
  }

  private async emitCommand(event: string, payload: object): Promise<CommandAnswer> {
    try {
      const ack = await this.transport.emitWithAck(event, payload, COMMAND_ACK_TIMEOUT_MS);
      return { answered: true, ack };
    } catch {
      return { answered: false };
    }
  }
}

function resultOf(answer: unknown): BoardCommandResult {
  const parsed = boardCommandAckDto.safeParse(answer);
  if (!parsed.success) return { ok: false, failure: 'unexpected' };
  if (parsed.data.ok) {
    const { version, createdIds } = parsed.data;
    return createdIds ? { ok: true, version, createdIds } : { ok: true, version };
  }
  const { error } = parsed.data;
  const failure = ackFailureOf(error);
  if (!error.retryAfterSeconds) return { ok: false, failure };
  return { ok: false, failure, retryAfterSeconds: error.retryAfterSeconds };
}

/** The failure of a refused ack: the plan's own (with its `planLimit`), or the code's.
 *
 *  Example: `ackFailureOf({ code: 'PLAN_LIMIT', message, planLimit }) // { kind: 'plan_limit', planLimit }` */
export function ackFailureOf(error: ApiErrorDto): BoardCommandFailure {
  if (error.code === PLAN_LIMIT_CODE && error.planLimit) {
    return { kind: 'plan_limit', planLimit: error.planLimit };
  }
  return boardFailureOf(error.code);
}

/** The failure a board refusal code stands for (`unexpected` when unknown).
 *
 *  Example: `boardFailureOf('SCENE_NOT_FOUND') // 'scene_not_found'` */
export function boardFailureOf(code: string): BoardFailureCode {
  return FAILURE_BY_CODE[code] ?? 'unexpected';
}
