import type { RestackTokensCommandDto, TokensRestackedDto } from '@lorkarium/contracts';
import { restackedTokens, type StackedToken, type StackMove } from '@lorkarium/game-core';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf } from '../campaigns/member-access';
import type { BoardPublisherPort, GridEvent } from '../scenes/board-publisher.port';
import { inLockedGrid } from '../scenes/locked-scene';
import { TokenAccessBo } from './token-access.bo';
import { posedNowOf } from './token-patrol-pause';
import type { TokenTransactionRunner } from './token-transaction';
import { withSeersOf } from './token-veil';
import {
  controlVeilOf,
  cutsOf,
  entriesSeenBy,
  invisibleTo,
  type TokenVeil,
} from './token-veil.mapper';
import type { StackTokenPo } from './tokens.dao';
import { TokenNotFoundError } from './tokens.error';

export type RestackTokens = Omit<RestackTokensCommandDto, 'actionId' | 'campaignId'>;

export type TokenStackServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership' | 'listMembers'>;
  transaction: TokenTransactionRunner;
  publisher: BoardPublisherPort;
  clock: ClockPort;
}>;

const STACKS_SEEN_BY = entriesSeenBy<GridEvent<TokensRestackedDto>>('stacks');

/** Who is on top among overlapping tokens (`token:restack`): the permission of moving, the rule of
 *  the game-core over what the requester sees, one write and one version. */
export class TokenStackService {
  constructor(private readonly deps: TokenStackServiceDeps) {}

  /** All or nothing; a command that changes nothing still bumps and publishes `stacks: []`.
   *  A running patrol is overlapped where it is now and keeps walking.
   *
   *  Example: `await tokenStack.restack(user.id, campaignId, { tokenIds, move: 'up' })` */
  async restack(userId: string, campaignId: string, command: RestackTokens): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const now = this.deps.clock.now();
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedGrid(this.deps.transaction, address, async ({ daos, scene }) => {
      const rows = await daos.tokens.stackOfScene(scene.id);
      requireMovable(access, rows, command.tokenIds);
      const veil = await withSeersOf(daos, scene.id, controlVeilOf(rows.map(controlOfStacked)));
      const seen = seenBy(access, userId, posedNowOf(rows, now).rows, veil);
      const stacks = restackedTokens(seen, command.tokenIds, command.move satisfies StackMove);
      await daos.tokens.restack(scene.id, stacks);
      return { stacks, veil };
    });
    const { sceneId, version } = saved;
    const { stacks, veil } = saved.value;
    const event = { campaignId, sceneId, version, at: now.toISOString(), stacks: [...stacks] };
    this.deps.publisher.tokensRestacked(event, cutsOf(event, veil, STACKS_SEEN_BY));
    return version;
  }
}

/** Each chosen id on the grid and movable by the requester (control and layer). */
function requireMovable(
  access: CampaignAccessBo,
  rows: readonly StackTokenPo[],
  tokenIds: readonly string[],
): void {
  const byId = new Map(rows.map((row) => [row.token.id, row]));
  for (const tokenId of tokenIds) {
    const row = byId.get(tokenId);
    if (!row) throw new TokenNotFoundError(access.campaignIdOf(), tokenId);
    const control = { tokenId, controllerIds: row.controllerIds };
    new TokenAccessBo(access, control).requireMove('restack', row.token.layer);
  }
}

function controlOfStacked({ token, controllerIds }: StackTokenPo) {
  return { tokenId: token.id, controllerIds, hidden: token.hidden };
}

// A token the requester does not see neither moves nor counts: it would give itself away.
function seenBy(
  access: CampaignAccessBo,
  userId: string,
  rows: readonly StackTokenPo[],
  veil: TokenVeil,
): StackedToken[] {
  const unseen = access.isMaster() ? new Set<string>() : invisibleTo(veil, userId);
  return rows
    .filter(({ token }) => !unseen.has(token.id))
    .map(({ token }) => {
      const { id, col, row, width, height, layer, stackOrder } = token;
      return { id, col, row, width, height, layer, stackOrder };
    });
}
