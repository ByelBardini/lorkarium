import type {
  ActiveConditionDto,
  BarInputDto,
  TokenLightDto,
  SightDto,
  TokenBarDto,
  TokenDto,
  UpdateTokenCommandDto,
} from '@lorkarium/contracts';
import {
  blockersIgnoredAt,
  coneOf,
  eyeFieldOf,
  eyeOf,
  lightRange,
  lightSource,
  sightBlockerOf,
  sightOutline,
  sightRange,
  tokenCenter,
  type Eye,
  type LightSource,
  type SceneSize,
  type SightBlocker,
  type SightOutline,
} from '@lorkarium/game-core';
import { cellsNumeric } from '../../database/cells-numeric';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignTokenRightsPo } from '../campaigns/campaigns.dao';
import type { TokenAudience } from './token-access.bo';
import { TokenAuthorshipBo, type AuthoredToken, type EditedToken } from './token-authorship.bo';
import { toTokenAuraDto, toTokenAuraPo } from './token-aura.mapper';
import { framingColumnsOf, framingDtoOf } from './token-framing.mapper';
import {
  toBarPhaseDto,
  toBarPhasesPo,
  toTokenFormInputsPo,
  toTokenFormsDto,
} from './token-form.mapper';
import { tokenPhaseImageOf } from './token-phase-images';
import { toTokenPatrolDto } from './token-patrol.mapper';
import type { TokenRow, TokenUpdatePo } from './tokens.dao';
import type {
  TokenBarInputPo,
  TokenBarPo,
  TokenFramingPo,
  TokenLightPo,
  TokenLookPo,
  TokenPo,
  TokenSightPo,
} from './tokens.po';

/** A token as one audience may see it: `others` never receive a `controllers` bar nor the forms,
 *  and the bars they do receive keep their position (the second does not become "the first").
 *
 *  Example: `toTokenDto(row, access.audience())` */
export function toTokenDto(
  row: TokenRow,
  audience: TokenAudience,
  conditions: readonly ActiveConditionDto[] = [],
): TokenDto {
  const { id, name, initials, side, width, height, col, row: tokenRow, layer } = row.token;
  const { stackOrder, imageAssetId, frame, flipX, flipY, facing, defeated, sightAngle } = row.token;
  const bars = row.bars.filter((bar) => audience === 'privileged' || bar.visibility === 'everyone');
  return {
    id,
    name,
    initials,
    side,
    width,
    height,
    col,
    row: tokenRow,
    layer,
    stackOrder,
    controllerIds: [...row.controllerIds],
    imageAssetId,
    frame,
    framing: framingDtoOf(row.token),
    flipX,
    flipY,
    facing,
    defeated,
    sightAngle,
    sight: sightOfToken(row.token),
    light: lightOfToken(row.token),
    lightLit: row.token.lightLit,
    aura: toTokenAuraDto(row.token),
    hidden: row.token.hidden,
    blocksSight: row.token.blocksSight,
    magicSight: magicSightOfToken(row.token),
    canControl: audience === 'privileged',
    bars: bars.map(toTokenBarDto),
    conditions: [...conditions],
    characterId: row.token.characterId,
    createdBy: row.token.createdBy,
    forms: toTokenFormsDto(row.forms, audience),
    activeFormId: row.token.activeFormId,
    barPhases: audience === 'privileged' ? row.barPhases.map(toBarPhaseDto) : [],
    phaseImageAssetId: tokenPhaseImageOf(row),
    patrol: row.patrol && toTokenPatrolDto(row.patrol),
  };
}

/** The table settings as stored (or a campaign gone) → the rule's two switches; absent is off.
 *
 *  Example: `toTokenAuthorshipBo(access, await campaigns.tokenRightsOf(campaignId))` */
export function toTokenAuthorshipBo(
  access: CampaignAccessBo,
  stored: CampaignTokenRightsPo | undefined,
): TokenAuthorshipBo {
  const rights = {
    create: stored?.playersCreateTokens ?? false,
    delete: stored?.playersDeleteTokens ?? false,
  };
  return new TokenAuthorshipBo(access, rights);
}

/** A saved token → who created it and its link, for the delete rule.
 *
 *  Example: `authorship.requireDelete(rows.map(toAuthoredToken))` */
export function toAuthoredToken({ token, controllerIds }: TokenRow): AuthoredToken {
  const { id: tokenId, createdBy, characterId } = token;
  return { tokenId, createdBy, characterId, controllerIds };
}

/** A saved token → its authorship and its vision as the wire carries it, for the edit rule.
 *
 *  Example: `authorship.requireEdit(toEditedToken(found), command)` */
export function toEditedToken(row: TokenRow): EditedToken {
  const vision = {
    sight: sightOfToken(row.token),
    light: lightOfToken(row.token),
    sightAngle: row.token.sightAngle,
    blocksSight: row.token.blocksSight,
    magicSight: magicSightOfToken(row.token),
  };
  return { ...toAuthoredToken(row), vision };
}

/** The bars of a command → the rows to save, in the order sent (their position).
 *
 *  Example: `await tokens.insert({ token, bars: toBarInputsPo(command.bars), controllerIds })` */
export function toBarInputsPo(bars: readonly BarInputDto[]): TokenBarInputPo[] {
  return bars.map(({ label, current, max, temp, color, visibility, display }) => ({
    label,
    current,
    max,
    temp,
    color,
    visibility,
    display,
  }));
}

type UpdatedFields = Pick<
  UpdateTokenCommandDto,
  | 'name'
  | 'initials'
  | 'side'
  | 'width'
  | 'height'
  | 'controllerIds'
  | 'bars'
  | 'sight'
  | 'sightAngle'
  | 'light'
  | 'aura'
  | 'blocksSight'
  | 'magicSight'
  | 'forms'
  | 'barPhases'
  | 'framing'
  | Exclude<keyof TokenLookPo, keyof TokenFramingPo>
>;

/** `token:update` fields → what to save, with the controllers already checked by the rule; a look
 *  field the command left out is not written (the token keeps it), and absent forms are kept.
 *
 *  Example: `toTokenUpdatePo(command, rules.controllers(command.controllerIds))` */
export function toTokenUpdatePo(
  command: UpdatedFields,
  controllerIds: readonly string[],
): TokenUpdatePo {
  const { name, initials, side, width, height } = command;
  return {
    fields: {
      name,
      initials,
      side,
      width,
      height,
      ...definedLookOf(command),
      ...(command.framing === undefined ? {} : framingColumnsOf(command.framing)),
      ...(command.sight === undefined ? {} : toTokenSightPo(command.sight)),
      ...(command.sightAngle === undefined ? {} : { sightAngle: command.sightAngle }),
      ...(command.light === undefined ? {} : toTokenLightPo(command.light)),
      ...(command.aura === undefined ? {} : toTokenAuraPo(command.aura)),
      ...(command.blocksSight === undefined ? {} : { blocksSight: command.blocksSight }),
      ...(command.magicSight === undefined ? {} : toTokenMagicSightPo(command.magicSight)),
    },
    bars: toBarInputsPo(command.bars),
    controllerIds,
    ...(command.forms === undefined ? {} : { forms: toTokenFormInputsPo(command.forms) }),
    ...(command.barPhases === undefined ? {} : { barPhases: toBarPhasesPo(command.barPhases) }),
  };
}

/** A sight as sent → the two numeric columns, to the hundredth; `null` (blind) clears both.
 *
 *  Example: `toTokenSightPo({ bright: 12, dim: 4 }) // { sightBright: '12.00', sightDim: '4.00' }` */
export function toTokenSightPo(sight: SightDto | null | undefined): TokenSightPo {
  if (!sight) return { sightBright: null, sightDim: null };
  return { sightBright: cellsNumeric(sight.bright), sightDim: cellsNumeric(sight.dim) };
}

/** A light as sent → the two numeric columns, to the hundredth, its color and its beam; `null`
 *  (no light) clears the three and opens the beam back to 360.
 *
 *  Example: `toTokenLightPo({ bright: 4, dim: 4, color: 'fire', angle: 60 }) // { lightBright: '4.00', lightDim: '4.00', lightColor: 'fire', lightAngle: 60 }` */
export function toTokenLightPo(light: TokenLightDto | null | undefined): TokenLightPo {
  if (!light) return { lightBright: null, lightDim: null, lightColor: null, lightAngle: 360 };
  return {
    lightBright: cellsNumeric(light.bright),
    lightDim: cellsNumeric(light.dim),
    lightColor: light.color,
    lightAngle: light.angle,
  };
}

/** The light a saved token gives off, from the center of its footprint and in the cone of its
 *  beam toward its facing; `null` without a light or with it out. It leaves out the `blockers` it
 *  stands in and, always, the token itself.
 *
 *  Example: `rows.flatMap((row) => tokenLightOf(row, blockers) ?? [])` */
export function tokenLightOf(
  row: TokenRow,
  blockers: readonly SightBlocker[] = [],
): LightSource | null {
  const light = lightOfToken(row.token);
  const range = light ? lightRange(light.bright, light.dim) : null;
  const cone = coneOf(row.token.facing, row.token.lightAngle);
  const center = tokenCenter(row.token, row.token);
  const ignores = blockersIgnoredAt(center, blockers, row.token.id);
  return lightSource(center, range, row.token.lightLit, cone, ignores);
}

/** The eye of a saved token: every token is one; without darkvision it sees only what is lit, and
 *  below 360° only in its field (the cone toward its facing plus the ring around it). It leaves out
 *  the `blockers` it stands in and, always, the token itself.
 *
 *  Example: `rows.map((row) => tokenEyeOf(row, blockers))` */
export function tokenEyeOf(row: TokenRow, blockers: readonly SightBlocker[] = []): Eye {
  const sight = sightOfToken(row.token);
  const range = sight ? sightRange(sight.bright, sight.dim) : null;
  const { col, row: tokenRow, width, height, facing, sightAngle } = row.token;
  const field = eyeFieldOf({ x: col, y: tokenRow, width, height }, facing, sightAngle);
  const center = tokenCenter(row.token, row.token);
  return eyeOf(center, range, field, blockersIgnoredAt(center, blockers, row.token.id));
}

/** A saved token that blocks sight → its walls and polygons; `outline` is what its image's asset
 *  stores. Stored data the game-core refuses is a broken table and throws citing the token.
 *
 *  Example: `tokenBlockerOf(row, outlines.get(row.token.imageAssetId ?? '') ?? null, scene)` */
export function tokenBlockerOf(
  row: TokenRow,
  outline: SightOutline | null,
  scene: SceneSize,
): SightBlocker {
  const { id: tokenId, col: x, row: y, width, height } = row.token;
  const { imageAssetId, frame, facing, flipX, flipY } = row.token;
  const box = { x, y, width, height };
  const look = { frame, hasImage: imageAssetId !== null, facing, flipX, flipY };
  return sightBlockerOf({ tokenId, box, ...look, outline: storedOutline(tokenId, outline) }, scene);
}

function storedOutline(tokenId: string, stored: SightOutline | null): SightOutline | null {
  try {
    return stored && sightOutline(stored);
  } catch (cause) {
    throw new Error(`token ${tokenId} has an outline saved broken: ${String(cause)}`, { cause });
  }
}

/** A magic sight as sent → its numeric column, to the hundredth; `null` (none) clears it.
 *
 *  Example: `toTokenMagicSightPo(10 / 3) // { magicSight: '3.33' }` */
export function toTokenMagicSightPo(cells: number | null | undefined): Pick<TokenPo, 'magicSight'> {
  return { magicSight: cells === null || cells === undefined ? null : cellsNumeric(cells) };
}

function magicSightOfToken({ magicSight }: Pick<TokenPo, 'magicSight'>): number | null {
  return magicSight === null ? null : Number(magicSight);
}

function sightOfToken({ sightBright, sightDim }: TokenSightPo): SightDto | null {
  return rangeOfColumns(sightBright, sightDim);
}

function lightOfToken(columns: TokenLightPo): TokenLightDto | null {
  const range = rangeOfColumns(columns.lightBright, columns.lightDim);
  return range && { ...range, color: columns.lightColor, angle: columns.lightAngle };
}

function rangeOfColumns(
  bright: TokenPo['sightBright'],
  dim: TokenPo['sightDim'],
): Readonly<{ bright: number; dim: number }> | null {
  if (bright === null || dim === null) return null;
  return { bright: Number(bright), dim: Number(dim) };
}

function definedLookOf(command: Partial<TokenLookPo>): Partial<TokenLookPo> {
  const look: Partial<TokenLookPo> = {};
  if (command.imageAssetId !== undefined) look.imageAssetId = command.imageAssetId;
  if (command.frame !== undefined) look.frame = command.frame;
  if (command.flipX !== undefined) look.flipX = command.flipX;
  if (command.flipY !== undefined) look.flipY = command.flipY;
  return look;
}

/** A saved bar (a token's or a character's) as the wire carries it.
 *
 *  Example: `row.bars.map(toTokenBarDto)` */
export function toTokenBarDto(bar: Omit<TokenBarPo, 'tokenId'>): TokenBarDto {
  const { id, position, label, current, max, temp, color, visibility, display } = bar;
  return { id, position, label, current, max, temp, color, visibility, display };
}
