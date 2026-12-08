import { z } from 'zod';
import { memberColorDto } from '../account/username.dto';
import { planLimitsDto } from '../plans/plan-limits.dto';
import { userPlanDto } from '../plans/user-plan.dto';
import { campaignCoverDto } from './campaign-cover.dto';
import { campaignTagsDto } from './campaign-tags.dto';

/** Role inside one campaign; unrelated to the global account role. */
export const campaignRoleDto = z.enum(['master', 'player', 'spectator']);

export type CampaignRoleDto = z.infer<typeof campaignRoleDto>;

export const campaignVisibilityDto = z.enum(['public', 'private']);

export type CampaignVisibilityDto = z.infer<typeof campaignVisibilityDto>;

/** Where the campaign stands; the pt-BR label and the dot color live in the client. */
export const campaignStatusDto = z.enum(['building', 'recruiting', 'ongoing', 'finished']);

export type CampaignStatusDto = z.infer<typeof campaignStatusDto>;

/** A fixed content warning, comparable and highlighted apart from the free tags. */
export const contentWarningDto = z.enum([
  'adult',
  'violence',
  'horror',
  'gore',
  'strong-language',
  'sensitive-themes',
]);

export type ContentWarningDto = z.infer<typeof contentWarningDto>;

/** The content warnings of a campaign, each once, in the order they came.
 *
 *  Example: `contentWarningsDto.parse(['gore', 'gore']) // ['gore']` */
export const contentWarningsDto = z
  .array(contentWarningDto)
  .transform((warnings) => [...new Set(warnings)]);

/** The game-core `INITIATIVE_FORMULA_MAX_LENGTH`, repeated: contracts depends only on zod. */
export const INITIATIVE_FORMULA_MAX_LENGTH = 100;

/** The table's initiative dice (`1d20`), trimmed; the notation is read by the server with the
 *  game-core, not here.
 *
 *  Example: `initiativeFormulaDto.parse('  1d20 ') // '1d20'` */
export const initiativeFormulaDto = z.string().trim().min(1).max(INITIATIVE_FORMULA_MAX_LENGTH);

/** The campaign as anyone in it sees it, without what depends on who reads it; the payload of
 *  `session:campaignUpdated`. `ownerId` is the creator, the one fixed master (`masterName` is
 *  theirs); co-masters are other `master` members. `playersCreateTokens`/`playersDeleteTokens` are the table settings
 *  that open creating, editing and deleting their own tokens to players (game-core `token-rights`).
 *  `playersRollInitiative` opens the "Rolando iniciativa" phase, where each player rolls
 *  `initiativeFormula` plus a modifier of their own (the server rolls it).
 *  `photoAssetId`/`bannerAssetId` are the 1:1 photo and the 3:1 banner (`null` = the screen falls
 *  back to the `cover`, which the client resolves).
 *  `limits` are the owner's effective ones (an admin owner gets `amigo_do_dono`'s): they hold for
 *  every member, and the client only anticipates them. */
export const campaignInfoDto = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  system: z.string().nullable(),
  status: campaignStatusDto,
  description: z.string().nullable(),
  visibility: campaignVisibilityDto,
  ownerId: z.uuid(),
  masterName: z.string(),
  memberCount: z.number().int().positive(),
  cover: campaignCoverDto,
  photoAssetId: z.uuid().nullable(),
  bannerAssetId: z.uuid().nullable(),
  /** The owner's plan has `campaignArt`: without it the screens draw the cover and the banner
   *  from the photo (a cover or banner image already set before still shows). */
  campaignArt: z.boolean(),
  contentWarnings: contentWarningsDto,
  tags: campaignTagsDto,
  playersCreateTokens: z.boolean(),
  playersDeleteTokens: z.boolean(),
  playersRollInitiative: z.boolean(),
  initiativeFormula: initiativeFormulaDto,
  limits: planLimitsDto,
});

export type CampaignInfoDto = z.infer<typeof campaignInfoDto>;

/** One row of the signed-in user's campaign list. `juggernaut` says the reader is an admin in
 *  juggernaut mode there (then `myRole` is `master`).
 *
 *  Example: `campaignSummaryDto.parse(body).myRole // 'master'` */
export const campaignSummaryDto = campaignInfoDto.extend({
  myRole: campaignRoleDto,
  juggernaut: z.boolean(),
  lastEnteredAt: z.iso.datetime().nullable(),
});

export type CampaignSummaryDto = z.infer<typeof campaignSummaryDto>;

/** A participant in the detail modal: the nickname, the effective color, the photo, the plan
 *  seal (the stored `plan`, the global role `admin` and the Dono do Lorkarium
 *  `lorkariumOwner`) and whether they have the campaign open right now. */
export const campaignMemberDto = z.strictObject({
  userId: z.uuid(),
  name: z.string(),
  role: campaignRoleDto,
  color: memberColorDto,
  avatarId: z.uuid().nullable(),
  plan: userPlanDto,
  admin: z.boolean(),
  lorkariumOwner: z.boolean(),
  online: z.boolean(),
});

export type CampaignMemberDto = z.infer<typeof campaignMemberDto>;

/** The campaign as its detail modal shows it; `joinCode` is `null` for anyone but the master.
 *  `lastAccessAt` is the latest entry of any member (`null` = nobody entered yet).
 *
 *  Example: `campaignDetailDto.parse(body.campaign).members[0].role // 'master'` */
export const campaignDetailDto = campaignSummaryDto.extend({
  members: z.array(campaignMemberDto),
  joinCode: z.string().nullable(),
  hasPassword: z.boolean(),
  createdAt: z.iso.datetime(),
  lastAccessAt: z.iso.datetime().nullable(),
});

export type CampaignDetailDto = z.infer<typeof campaignDetailDto>;

/** Response of `GET /api/campaigns`. */
export const listCampaignsResponseDto = z.strictObject({
  campaigns: z.array(campaignSummaryDto),
});

export type ListCampaignsResponseDto = z.infer<typeof listCampaignsResponseDto>;

/** Response of `POST /api/campaigns`, `GET`/`PATCH /api/campaigns/:campaignId` and
 *  `POST /api/campaigns/:campaignId/join-code`. */
export const campaignResponseDto = z.strictObject({ campaign: campaignDetailDto });

export type CampaignResponseDto = z.infer<typeof campaignResponseDto>;

/** Path params of every `/api/campaigns/:campaignId` route. */
export const campaignIdParamsDto = z.strictObject({ campaignId: z.uuid() });

export type CampaignIdParamsDto = z.infer<typeof campaignIdParamsDto>;
