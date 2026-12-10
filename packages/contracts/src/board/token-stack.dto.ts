import { z } from 'zod';
import { boardCommandShape, boardEventShape } from './board-event.dto';
import { tokenDto } from './token.dto';
import { tokenIdGroupDto } from './token-id-group.dto';

export const tokenStackMoveDto = z.enum(['front', 'back', 'up', 'down']);

/** `token:restack` (whoever may move each token): reorders 1 to 64 tokens inside their layers,
 *  all or nothing, one version. `up` and `down` pass the next token that overlaps.
 *
 *  Example: `restackTokensCommandDto.parse({ actionId, campaignId, tokenIds: [id], move: 'up' })` */
export const restackTokensCommandDto = z.strictObject({
  ...boardCommandShape,
  tokenIds: tokenIdGroupDto,
  move: tokenStackMoveDto,
});
export type RestackTokensCommandDto = z.infer<typeof restackTokensCommandDto>;

const tokenStackDto = z.strictObject({
  tokenId: z.uuid(),
  stackOrder: tokenDto.shape.stackOrder,
});

/** `token:restacked`: the new `stackOrder` of each token that changed; empty when none did. */
export const tokensRestackedDto = z.strictObject({
  ...boardEventShape,
  stacks: z.array(tokenStackDto),
});
export type TokensRestackedDto = z.infer<typeof tokensRestackedDto>;
