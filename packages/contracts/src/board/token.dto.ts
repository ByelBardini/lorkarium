import { z } from 'zod';
import { paletteOrHexDto } from '../color/hex-color.dto';
import { boardCommandShape, boardEventShape } from './board-event.dto';
import { combatDto } from './combat.dto';
import { activeConditionDto } from './condition.dto';
import { coneAngleDto, facingDto } from './direction.dto';
import { tokenLightDto } from './light.dto';
import { REACH_MAX, reachSideDto } from './reach.dto';
import { cellIndexDto, tokenSideLengthDto } from './half-cell.dto';
import { tokenAuraDto } from './token-aura.dto';
import { barPhasesDto } from './token-bar-phase.dto';
import { tokenFormsDto } from './token-form.dto';
import { tokenFrameDto } from './token-frame.dto';
import { tokenFramingDto } from './token-framing.dto';
import { patrolPausesShape, tokenPatrolDto } from './token-patrol.dto';

export {
  TOKEN_SIZE_MAX,
  TOKEN_SIZE_MIN,
  cellIndexDto,
  halfCellDto,
  tokenSideLengthDto,
} from './half-cell.dto';
export { tokenFrameDto, type TokenFrameDto } from './token-frame.dto';

export const MAX_BARS_PER_TOKEN = 8;
/** Tokens a scene keeps at most (above the 300 of the target scale; it protects snapshot and render). */
export const TOKENS_PER_SCENE_MAX = 500;
/** The refusal code of a create or paste that would pass `TOKENS_PER_SCENE_MAX`, all or nothing. */
export const TOKEN_LIMIT_CODE = 'TOKEN_LIMIT';
/** Tokens of a scene that may block sight at most: with 48 vertices each, 2400 more wall segments,
 *  below the 4000 of the walls. */
export const TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX = 50;
/** The refusal code of a command that would pass `TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX`. */
export const TOKEN_BLOCKER_LIMIT_CODE = 'TOKEN_BLOCKER_LIMIT';
/** The bar values stop at ±this (current) and the maximum goes up to it. */
export const BAR_VALUE_LIMIT = 99_999;
export const TOKEN_NAME_MAX_LENGTH = 60;
export const TOKEN_INITIALS_MAX_LENGTH = 3;
export const BAR_LABEL_MAX_LENGTH = 24;

export const tokenSideDto = z.enum(['ally', 'enemy', 'neutral']);
export type TokenSideDto = z.infer<typeof tokenSideDto>;

/** The three drawing layers of a scene; the order is the drawing order, top to bottom. */
export const tokenLayerDto = z.enum(['tokens', 'objects', 'background']);
export type TokenLayerDto = z.infer<typeof tokenLayerDto>;

/** The five fixed bar colors of the design system (`chart-1..4` and ash). */
export const BAR_PALETTE = ['gold', 'steel', 'ember', 'moss', 'ash'] as const;

/** One name of the fixed palette, for the exhaustive readers.
 *
 *  Example: `barPaletteDto.parse('gold')` */
export const barPaletteDto = z.enum(BAR_PALETTE);
export type BarPaletteDto = z.infer<typeof barPaletteDto>;

/** A bar color: a name of the palette, which follows later tone adjustments, or a custom hex.
 *
 *  Example: `barColorDto.parse('#FFAA00') // '#ffaa00'` */
export const barColorDto = paletteOrHexDto(BAR_PALETTE);
export type BarColorDto = z.infer<typeof barColorDto>;

/** "Todos veem" or "Só mestre e quem controla": the server omits a `controllers` bar for others. */
export const barVisibilityDto = z.enum(['everyone', 'controllers']);
export type BarVisibilityDto = z.infer<typeof barVisibilityDto>;

/** How every viewer reads the numbers of a bar: "32 / 45" or "71%". Only the display: the
 *  values travel the same either way. */
export const barDisplayDto = z.enum(['number', 'percent']);
export type BarDisplayDto = z.infer<typeof barDisplayDto>;

/** The look of a token; not a secret, so every audience gets the same values. `defeated` (the red
 *  cross of a fallen foe) changes only by `token:restyleMany`: a new token or a copy is alive. */
const tokenAppearanceShape = {
  imageAssetId: z.uuid().nullable(),
  frame: tokenFrameDto,
  /** The part of the image the round frame shows (`null` = centered); the square ignores it. */
  framing: tokenFramingDto.nullable(),
  flipX: z.boolean(),
  flipY: z.boolean(),
  defeated: z.boolean(),
};

/** The longest bright or dim sight, in cells (game-core `SIGHT_RANGE_MAX`). */
export const SIGHT_RANGE_MAX = REACH_MAX;
/** Bends one move may carry (the drag's path around walls). */
export const MOVE_PATH_MAX = 32;

/** How far a token sees, in cells: fully up to `bright`, then `dim` more in silhouettes
 *  (game-core `sightRange`, rewritten because contracts depends only on zod). `null` = blind.
 *
 *  Example: `sightDto.parse({ bright: 12, dim: 4 })` */
export const sightDto = z.strictObject({
  bright: reachSideDto('sight', 'bright'),
  dim: reachSideDto('sight', 'dim'),
});
export type SightDto = z.infer<typeof sightDto>;

/** The longest magic sight, in cells (game-core `MAGIC_SIGHT_RANGE_MAX`). */
export const MAGIC_SIGHT_MAX = REACH_MAX;

/** How far a token sees what is invisible, in cells from the edge of the target (`null` = no magic
 *  sight); the client still needs the same eye to see it (game-core `magicSightLevel`). NaN goes
 *  through to the refine so the refusal cites it.
 *
 *  Example: `magicSightDto.parse(6)` → `6` */
export const magicSightDto = z
  .union([z.number(), z.nan(), z.null()])
  .superRefine((value, context) => {
    if (value === null) return;
    if (Number.isFinite(value) && value >= 0 && value <= MAGIC_SIGHT_MAX) return;
    context.addIssue({
      code: 'custom',
      message: `magicSight ${value} is invalid; expected 0 to ${MAGIC_SIGHT_MAX} cells or null`,
    });
  });

const barCurrentDto = z.number().int().min(-BAR_VALUE_LIMIT).max(BAR_VALUE_LIMIT);
const barMaxDto = z.number().int().min(1).max(BAR_VALUE_LIMIT);
const barTempDto = z.number().int().min(0).max(BAR_VALUE_LIMIT);

/** A bar as the master writes it (create or edit); its position is its index in the list. */
export const barInputDto = z.strictObject({
  label: z.string().trim().min(1).max(BAR_LABEL_MAX_LENGTH),
  current: barCurrentDto,
  max: barMaxDto,
  /** The temporary value over the current: a subtraction spends it first, an addition never
   *  reaches it. */
  temp: barTempDto.default(0),
  color: barColorDto,
  visibility: barVisibilityDto,
  display: barDisplayDto.default('number'),
});
export type BarInputDto = z.infer<typeof barInputDto>;

/** A bar as a viewer receives it; `position` 0 is the one drawn on the token. */
export const tokenBarDto = barInputDto.extend({
  id: z.uuid(),
  position: z
    .number()
    .int()
    .min(0)
    .max(MAX_BARS_PER_TOKEN - 1),
});
export type TokenBarDto = z.infer<typeof tokenBarDto>;

const tokenFieldsShape = {
  name: z.string().trim().min(1).max(TOKEN_NAME_MAX_LENGTH),
  initials: z.string().trim().min(1).max(TOKEN_INITIALS_MAX_LENGTH),
  side: tokenSideDto,
  width: tokenSideLengthDto,
  height: tokenSideLengthDto,
  controllerIds: z.array(z.uuid()).max(32),
};

/** A token as one viewer may see it: redacted bars are simply absent, and `canControl` is the
 *  server's answer to "may this viewer move it and touch its bars". `light` (`null` = emits none)
 *  and `lightLit` are the same for everyone: the client needs them for the fog.
 *
 *  Example: `tokenDto.parse(event.token).bars[0]?.position // 0 when the first bar is visible` */
export const tokenDto = z.strictObject({
  id: z.uuid(),
  ...tokenFieldsShape,
  col: cellIndexDto,
  row: cellIndexDto,
  layer: tokenLayerDto,
  /** Who draws over whom inside the layer: greater is on top. Not a secret. */
  stackOrder: z.number().int().positive(),
  ...tokenAppearanceShape,
  facing: facingDto,
  sightAngle: coneAngleDto('sight'),
  sight: sightDto.nullable(),
  light: tokenLightDto.nullable(),
  lightLit: z.boolean(),
  /** The aura around it (`null` = none); like the look, every audience gets the same one. */
  aura: tokenAuraDto.nullable(),
  /** Hidden from the players: only the masters and its controllers ever receive it. */
  hidden: z.boolean(),
  /** Cuts sight and light by the shape of its art, like a curtain; only the master sets it, and it
   *  is no secret: the client draws the fog with it. */
  blocksSight: z.boolean(),
  /** Sees invisible tokens up to this many cells; only the master sets it, and it is no secret. */
  magicSight: magicSightDto,
  canControl: z.boolean(),
  bars: z.array(tokenBarDto).max(MAX_BARS_PER_TOKEN),
  /** The phases of its main bar while it shows no form (a linked token wears its character's), only
   *  for the masters and its controllers; the others get `[]`. */
  barPhases: barPhasesDto,
  /** The image of the phase it is in now (`null` = its usual art), resolved by the server for
   *  everyone: the client draws it over `imageAssetId` and never needs the thresholds. */
  phaseImageAssetId: z.uuid().nullable(),
  conditions: z.array(activeConditionDto),
  /** The character this token is an instance of (`null` = a free token). A linked token already
   *  comes with the character's identity, look, bars, controllers and conditions. */
  characterId: z.uuid().nullable(),
  /** Who created it (`null` = before authorship was kept, or the account is gone); not a secret,
   *  every audience gets it. A player edits and deletes only their own (game-core `token-rights`). */
  createdBy: z.uuid().nullable(),
  /** Its named forms (a linked token wears its character's), only for the masters and its controllers;
   *  the others get `[]` and just the `activeFormId` (the list would reveal the unused forms). */
  forms: tokenFormsDto,
  /** The form it shows now, or `null`: changing the image or the size by hand clears it. */
  activeFormId: z.uuid().nullable(),
  /** Its patrol route and timeline (`null` = none), the same for every audience that gets the
   *  token: each client derives where it walks now from it. */
  patrol: tokenPatrolDto.nullable(),
});
export type TokenDto = z.infer<typeof tokenDto>;

/** `token:create` (master, or a player with the create setting); without a `layer` the token lands on `tokens`, and without appearance
 *  it is the initials disc looking right (a paste sends the copied look and facing).
 *
 *  Example: `createTokenCommandDto.parse({ actionId, campaignId, name, …, layer: 'objects' })` */
export const createTokenCommandDto = z.strictObject({
  ...boardCommandShape,
  ...tokenFieldsShape,
  col: cellIndexDto,
  row: cellIndexDto,
  layer: tokenLayerDto.default('tokens'),
  imageAssetId: tokenAppearanceShape.imageAssetId.default(null),
  frame: tokenFrameDto.default('square'),
  framing: tokenAppearanceShape.framing.default(null),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  facing: facingDto.default(0),
  sightAngle: coneAngleDto('sight').default(360),
  sight: sightDto.nullable().optional(),
  light: tokenLightDto.nullable().optional(),
  aura: tokenAuraDto.nullable().default(null),
  blocksSight: z.boolean().optional(),
  magicSight: magicSightDto.optional(),
  bars: z.array(barInputDto).max(MAX_BARS_PER_TOKEN),
  barPhases: barPhasesDto.default([]),
});
export type CreateTokenCommandDto = z.infer<typeof createTokenCommandDto>;
export type CreateTokenCommandInput = z.input<typeof createTokenCommandDto>;

/** `token:update` (master, or the creator with the create setting, never sight or light): everything but the position and the facing; the bars are replaced as a
 *  list, and an absent appearance field keeps what the token has. */
export const updateTokenCommandDto = z.strictObject({
  ...boardCommandShape,
  tokenId: z.uuid(),
  ...tokenFieldsShape,
  imageAssetId: tokenAppearanceShape.imageAssetId.optional(),
  frame: tokenFrameDto.optional(),
  framing: tokenAppearanceShape.framing.optional(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  sightAngle: coneAngleDto('sight').optional(),
  sight: sightDto.nullable().optional(),
  light: tokenLightDto.nullable().optional(),
  aura: tokenAuraDto.nullable().optional(),
  blocksSight: z.boolean().optional(),
  magicSight: magicSightDto.optional(),
  bars: z.array(barInputDto).max(MAX_BARS_PER_TOKEN),
  /** The forms replaced as a list, like the bars; absent keeps them. */
  forms: tokenFormsDto.optional(),
  /** The phases of the main bar replaced as a list; absent keeps them. */
  barPhases: barPhasesDto.optional(),
});
export type UpdateTokenCommandDto = z.infer<typeof updateTokenCommandDto>;

/** The bends of a drag between origin and destination, in token cells: the server checks the
 *  walls on each leg. Without it, the move is a straight line.
 *
 *  Example: `movePathDto.parse([{ col: 1, row: 10 }])` */
export const movePathDto = z
  .array(z.strictObject({ col: cellIndexDto, row: cellIndexDto }))
  .superRefine((bends, context) => {
    if (bends.length <= MOVE_PATH_MAX) return;
    context.addIssue({
      code: 'custom',
      message: `path has ${bends.length} bends; expected at most ${MOVE_PATH_MAX}`,
    });
  });
export type MovePathDto = z.infer<typeof movePathDto>;

/** `token:move` (master or a controller); `path` lists the bends around walls. */
export const moveTokenCommandDto = z.strictObject({
  ...boardCommandShape,
  tokenId: z.uuid(),
  col: cellIndexDto,
  row: cellIndexDto,
  path: movePathDto.optional(),
});
export type MoveTokenCommandDto = z.infer<typeof moveTokenCommandDto>;

/** The cell a token is dragged over, or `null` when its drag ended without a move. */
export const draggedCellDto = z.strictObject({ col: cellIndexDto, row: cellIndexDto }).nullable();

/** "−7" subtracts (the temp first), "+5" adds, "12" sets (the field is parsed on the client);
 *  `max` is the "Máx." field of the card, a new maximum that leaves the current alone, and `temp`
 *  its "Temp" field, a new temporary value. */
export const barChangeDto = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('add'),
    amount: z
      .number()
      .int()
      .min(-2 * BAR_VALUE_LIMIT)
      .max(2 * BAR_VALUE_LIMIT),
  }),
  z.strictObject({ op: z.literal('set'), value: barCurrentDto }),
  z.strictObject({ op: z.literal('max'), value: barMaxDto }),
  z.strictObject({ op: z.literal('temp'), value: barTempDto }),
]);
export type BarChangeDto = z.infer<typeof barChangeDto>;

/** `token:adjustBar` (master or a controller). */
export const adjustBarCommandDto = z.strictObject({
  ...boardCommandShape,
  tokenId: z.uuid(),
  barId: z.uuid(),
  change: barChangeDto,
});
export type AdjustBarCommandDto = z.infer<typeof adjustBarCommandDto>;

/** `token:delete` (master, or the creator with the delete setting). */
export const deleteTokenCommandDto = z.strictObject({ ...boardCommandShape, tokenId: z.uuid() });
export type DeleteTokenCommandDto = z.infer<typeof deleteTokenCommandDto>;

export const tokenCreatedDto = z.strictObject({ ...boardEventShape, token: tokenDto });
export type TokenCreatedDto = z.infer<typeof tokenCreatedDto>;

export const tokenUpdatedDto = z.strictObject({ ...boardEventShape, token: tokenDto });
export type TokenUpdatedDto = z.infer<typeof tokenUpdatedDto>;

export const tokenMovedDto = z.strictObject({
  ...boardEventShape,
  tokenId: z.uuid(),
  col: cellIndexDto,
  row: cellIndexDto,
  ...patrolPausesShape,
});
export type TokenMovedDto = z.infer<typeof tokenMovedDto>;

/** `combat` is the combat after the token left it (the turn may have passed), or `null` with none. */
export const tokenDeletedDto = z.strictObject({
  ...boardEventShape,
  tokenId: z.uuid(),
  combat: combatDto.nullable(),
});
export type TokenDeletedDto = z.infer<typeof tokenDeletedDto>;
