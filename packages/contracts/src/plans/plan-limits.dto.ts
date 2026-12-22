import { z } from 'zod';
import type { TokenAuraKindDto } from '../board/token-aura.dto';
import { userPlanDto } from './user-plan.dto';

// A leaf apart from the grid (`plan-limits.ts`, which reads the technical ceilings of the board
// DTOs): the account and campaign DTOs embed the shape without closing an import cycle through
// `api-error.dto`.

/** Every kind of aura, in the order the editor offers them. */
export const AURA_KINDS = [
  'color',
  'effect',
  'image',
] as const satisfies readonly TokenAuraKindDto[];

const countCeiling = z.number().int().nonnegative();

/** The limits that apply, already resolved for the role and the plan: the server
 *  sends them in `/me` (the account's) and in the table info (the owner's), so the client never
 *  repeats the rule. `null` = no ceiling of plan. `plan` is the plan whose grid this is.
 *
 *  Example: `planLimitsDto.parse(PLAN_LIMITS.free).maxScenes // 3` */
export const planLimitsDto = z.strictObject({
  plan: userPlanDto,
  maxCampaigns: countCeiling.nullable(),
  maxStorageBytes: countCeiling.nullable(),
  maxPlayers: countCeiling.nullable(),
  maxMasters: countCeiling.nullable(),
  maxSpectators: countCeiling.nullable(),
  maxScenes: countCeiling.nullable(),
  maxLibraryMaps: countCeiling.nullable(),
  maxSheetTemplates: countCeiling.nullable(),
  maxNpcSheets: countCeiling.nullable(),
  maxDocumentTabs: countCeiling,
  maxLights: countCeiling,
  /** Portal pairs of one grid; past it the newest are read only, still crossed. */
  maxPortals: countCeiling,
  maxBarsPerToken: countCeiling,
  maxFormsPerToken: countCeiling,
  /** Phases of the main bar in one list (the token's own, or one form's): the greater of the
   *  table's and the person's who edits. */
  maxBarPhasesPerList: countCeiling,
  maxPatrols: countCeiling,
  maxSightBlockers: countCeiling,
  maxSavedRolls: countCeiling,
  maxSavedRollFolders: countCeiling,
  /** Saved tokens of one member at one table (the greater of the table's and the person's). */
  maxSavedTokens: countCeiling,
  maxSavedTokenFolders: countCeiling,
  /** Round cycles of one table, and phases of one of them. */
  maxRoundCycles: countCeiling,
  maxRoundCyclePhases: countCeiling,
  maxDiceModelsPerRoll: countCeiling,
  maxMapSide: countCeiling,
  maxBackgroundSide: countCeiling,
  auraKinds: z.array(z.enum(AURA_KINDS)).readonly(),
  sceneCopy: z.boolean(),
  /** A grid born from a `.lkmap` of the Daidalos, ready with walls, doors and lights. */
  mapImport: z.boolean(),
  conditionImage: z.boolean(),
  desktopWindows: z.boolean(),
  customColor: z.boolean(),
  /** The table's own cover and banner images. Without it they come from the photo. */
  campaignArt: z.boolean(),
  /** The three images of the table animated (a GIF); without it a GIF keeps its first frame. */
  animatedCampaignArt: z.boolean(),
  privateCampaign: z.boolean(),
  /** The `.js` files of a sheet template run; without them the sheet opens with HTML, CSS and
   *  `data-lk` only. */
  sheetScripts: z.boolean(),
  /** The 3:1 banner on top of the account's own profile card. */
  profileBanner: z.boolean(),
  /** A token sees invisible tokens (its magic sight); past the plan it is kept, but not turned on. */
  magicSight: z.boolean(),
  /** A phase of a round cycle shows an image of the table; without it, only its icon. */
  roundCyclePhaseImage: z.boolean(),
  /** The account's own emojis (`:nome:`); past it the newest stop working, none is deleted. */
  maxCustomEmojis: countCeiling.nullable(),
  /** A custom emoji keeps its GIF animated; without it the first frame is shown. */
  animatedCustomEmojis: z.boolean(),
  /** Custom dice of one table; past it the newest are read only, still rollable. */
  maxCustomDice: countCeiling,
});
export type PlanLimits = z.infer<typeof planLimitsDto>;
