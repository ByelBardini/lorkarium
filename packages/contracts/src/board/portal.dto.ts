import { z } from 'zod';
import { boardCommandShape, boardEventShape } from './board-event.dto';
import { drawingColorDto } from './drawing.dto';
import { SCENE_CELLS_MAX } from './scene.dto';
import { tokensMovedDto } from './token-group.dto';
import { tokenIdGroupDto } from './token-id-group.dto';
import { patrolPausesShape } from './token-patrol.dto';

/** Portal pairs one scene keeps (conferred on the server, with the plan's own ceiling). */
export const PORTALS_PER_SCENE_MAX = 20;
export const PORTAL_NAME_MAX = 40;

// game-core `PORTAL_SIDE_MAX` written again: contracts only depends on zod.
const PORTAL_SIDE_MAX = 10;

const portalCellDto = z.number().int().min(0).max(SCENE_CELLS_MAX);
const portalSideDto = z.number().int().min(1).max(PORTAL_SIDE_MAX);

/** One end of a pair: the whole cells it covers and its image (`null` = only the ring). Whether
 *  both ends fit the grid without overlapping is the server's call (game-core `portalPairFits`).
 *
 *  Example: `portalEndDto.parse({ col: 0, row: 4, width: 2, height: 1, imageAssetId: null })` */
export const portalEndDto = z.strictObject({
  col: portalCellDto,
  row: portalCellDto,
  width: portalSideDto,
  height: portalSideDto,
  imageAssetId: z.uuid().nullable(),
});
export type PortalEndDto = z.infer<typeof portalEndDto>;

/** What the master sets on a pair: its name (`null` = unnamed), the color of the ring and the
 *  two ends. Editing and undoing always send it whole.
 *
 *  Example: `portalContentDto.parse({ name: 'Escada da torre', color: 'violet', a, b })` */
export const portalContentDto = z.strictObject({
  name: z.string().trim().min(1).max(PORTAL_NAME_MAX).nullable(),
  color: drawingColorDto,
  a: portalEndDto,
  b: portalEndDto,
});
export type PortalContentDto = z.infer<typeof portalContentDto>;

/** A confirmed pair. A `hidden` one only ever reaches the masters.
 *
 *  Example: `portalDto.parse({ id, name: null, color: 'moss', a, b, hidden: false })` */
export const portalDto = portalContentDto.extend({ id: z.uuid(), hidden: z.boolean() });
export type PortalDto = z.infer<typeof portalDto>;

/** `portal:create` (master): the ack names the id given (`createdIds`).
 *
 *  Example: `createPortalCommandDto.parse({ actionId, campaignId, portal, hidden: false })` */
export const createPortalCommandDto = z.strictObject({
  ...boardCommandShape,
  portal: portalContentDto,
  hidden: z.boolean(),
});
export type CreatePortalCommandDto = z.infer<typeof createPortalCommandDto>;

/** `portal:update` (master); `expect` is the content the pair must still have (the undo
 *  precondition).
 *
 *  Example: `updatePortalCommandDto.parse({ actionId, campaignId, portalId, portal })` */
export const updatePortalCommandDto = z.strictObject({
  ...boardCommandShape,
  portalId: z.uuid(),
  portal: portalContentDto,
  expect: portalContentDto.optional(),
});
export type UpdatePortalCommandDto = z.infer<typeof updatePortalCommandDto>;

/** `portal:setHidden` (master): hides the whole pair from the players, or shows it.
 *
 *  Example: `setPortalHiddenCommandDto.parse({ actionId, campaignId, portalId, hidden: true })` */
export const setPortalHiddenCommandDto = z.strictObject({
  ...boardCommandShape,
  portalId: z.uuid(),
  hidden: z.boolean(),
});
export type SetPortalHiddenCommandDto = z.infer<typeof setPortalHiddenCommandDto>;

/** `portal:delete` (master); `expect` is the content the pair must still have (undo).
 *
 *  Example: `deletePortalCommandDto.parse({ actionId, campaignId, portalId })` */
export const deletePortalCommandDto = z.strictObject({
  ...boardCommandShape,
  portalId: z.uuid(),
  expect: portalContentDto.optional(),
});
export type DeletePortalCommandDto = z.infer<typeof deletePortalCommandDto>;

/** `portal:cross` (whoever may move every token): 1 to 64 tokens standing on an end leave by the
 *  other, all or nothing. The end they are on is read from the board, never sent.
 *
 *  Example: `crossPortalCommandDto.parse({ actionId, campaignId, portalId, tokenIds: [kaelId] })` */
export const crossPortalCommandDto = z.strictObject({
  ...boardCommandShape,
  portalId: z.uuid(),
  tokenIds: tokenIdGroupDto,
});
export type CrossPortalCommandDto = z.infer<typeof crossPortalCommandDto>;

export const portalCreatedDto = z.strictObject({ ...boardEventShape, portal: portalDto });
export type PortalCreatedDto = z.infer<typeof portalCreatedDto>;

export const portalUpdatedDto = z.strictObject({ ...boardEventShape, portal: portalDto });
export type PortalUpdatedDto = z.infer<typeof portalUpdatedDto>;

export const portalDeletedDto = z.strictObject({ ...boardEventShape, portalId: z.uuid() });
export type PortalDeletedDto = z.infer<typeof portalDeletedDto>;

/** `token:teleportedMany`: tokens that vanish here and show up there, without the slide of
 *  `token:movedMany`. It never says which portal: the master may cross a hidden pair, and the id
 *  would give it away to the table.
 *
 *  Example: `tokensTeleportedDto.parse(event).moves[0]?.col` */
export const tokensTeleportedDto = z.strictObject({
  ...boardEventShape,
  moves: tokensMovedDto.shape.moves,
  ...patrolPausesShape,
});
export type TokensTeleportedDto = z.infer<typeof tokensTeleportedDto>;
