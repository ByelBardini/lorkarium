import type { CharacterRow, CharactersDao, WornCharacterRow } from '../characters/characters.dao';
import { CharacterNotFoundError } from '../characters/characters.error';
import type {
  CharacterBarInputPo,
  CharacterBarPo,
  CharacterLookChangesPo,
} from '../characters/characters.po';
import {
  requireCharactersLock,
  type LockedGridMaybeCharacters,
} from '../characters/locked-characters-grid';
import type { TokenRow, TokenUpdatePo } from './tokens.dao';
import type {
  TokenAuraPo,
  TokenBarPo,
  TokenFieldsPo,
  TokenFormInputPo,
  TokenFramingPo,
  TokenPo,
} from './tokens.po';

/** What a token linked to a character shows of it, besides the bars, the controllers and the
 *  forms: the place, size, layer, facing, flips, sight, light and the form shown stay its own. The
 *  aura is the character's too (the paladin's aura goes with him to every grid), and so is the
 *  framing of the round frame (it frames the character's image). */
export type TokenIdentityPo = Pick<
  TokenPo,
  'name' | 'initials' | 'side' | 'imageAssetId' | 'frame' | 'defeated'
> &
  TokenFramingPo &
  TokenAuraPo;

/** The identity of a token or a character, as a character lends it (and an unlinked token keeps
 *  a copy of it).
 *
 *  Example: `identityOf(lyra.character) // { name: 'Lyra', initials: 'LY', … }` */
export function identityOf(token: TokenIdentityPo): TokenIdentityPo {
  const { name, initials, side, imageAssetId, frame, defeated } = token;
  const look = { name, initials, side, imageAssetId, frame, defeated };
  return { ...look, ...framingColumnsOfRow(token), ...auraColumnsOf(token) };
}

/** A token as every reader sees it: linked, it wears its character's identity, bars, controllers
 *  and forms over its own place, look settings and form shown in the grid; unlinked (or with the
 *  character not found), it is itself. The bars and the forms keep the character's ids (a write
 *  lands on the character).
 *
 *  Example: `composedTokenRow(lyraOfEstrada, lyra).bars // the character's PV` */
export function composedTokenRow(row: TokenRow, character: WornCharacterRow | undefined): TokenRow {
  if (!character || row.token.characterId !== character.character.id) return row;
  const tokenId = row.token.id;
  return {
    token: { ...row.token, ...identityOf(character.character) },
    bars: character.bars.map((bar) => tokenBarOf(bar, tokenId)),
    controllerIds: character.controllerIds,
    forms: character.forms.map((form) => ({ ...form, tokenId })),
    barPhases: character.barPhases,
    patrol: row.patrol,
  };
}

type CharacterReads = Readonly<{ characters: Pick<CharactersDao, 'findInCampaign'> }>;
type CharactersReads = Readonly<{ characters: Pick<CharactersDao, 'findManyInCampaign'> }>;

/** The character a token wears, `null` for an unlinked one. A linked token needs the
 *  characters locked: without their lock, the run starts again with it
 *  (`requireCharactersLock`). Call it before the first write.
 *
 *  Example: `const lyra = await linkedCharacterIn(locked, row); if (lyra) await daos.characters.setBarValues(…)` */
export async function linkedCharacterIn(
  locked: LockedGridMaybeCharacters<CharacterReads>,
  row: TokenRow,
): Promise<CharacterRow | null> {
  const { characterId } = row.token;
  if (characterId === null) return null;
  requireCharactersLock(locked);
  return characterIn(locked.daos, locked.scene.campaignId, characterId);
}

/** The character of the table as saved now, or CHARACTER_NOT_FOUND citing the table and the id.
 *
 *  Example: `const reread = await characterIn(daos, campaignId, lyraId)` */
export async function characterIn(
  daos: CharacterReads,
  campaignId: string,
  characterId: string,
): Promise<CharacterRow> {
  const found = await daos.characters.findInCampaign(campaignId, characterId);
  if (!found) throw new CharacterNotFoundError(campaignId, characterId);
  return found;
}

/** The listed characters of the table as saved now (each once, in the table's order), in one
 *  read; one missing (gone, or of another table) → CHARACTER_NOT_FOUND citing it.
 *
 *  Example: `const changed = await charactersIn(daos, campaignId, [lyraId, bramId])` */
export async function charactersIn(
  daos: CharactersReads,
  campaignId: string,
  characterIds: readonly string[],
): Promise<CharacterRow[]> {
  const unique = [...new Set(characterIds)];
  if (unique.length === 0) return [];
  const found = await daos.characters.findManyInCampaign(campaignId, unique);
  const missing = unique.find((id) => !found.some(({ character }) => character.id === id));
  if (missing) throw new CharacterNotFoundError(campaignId, missing);
  return found;
}

type SharedStyle = Readonly<{
  imageAssetId?: unknown;
  frame?: unknown;
  framing?: unknown;
  defeated?: unknown;
  aura?: unknown;
}>;

/** The part of a style a linked token takes from its character (image, frame, framing, defeat
 *  mark, aura) and the part that stays its own in the grid (flips, light switch). Works on the style as
 *  sent, so each part is also the style its event carries.
 *
 *  Example: `splitStyle({ defeated: true, flipX: true }) // { shared: { defeated: true }, own: { flipX: true } }` */
export function splitStyle<S extends SharedStyle>(
  style: S,
): Readonly<{ shared: Partial<S>; own: Partial<S> }> {
  const { imageAssetId, frame, framing, defeated, aura, ...own } = style;
  const shared = definedOf({ imageAssetId, frame, framing, defeated, aura }) as Partial<S>;
  return { shared, own: definedOf(own) as Partial<S> };
}

/** What a `token:update` of a linked token writes on its character: the identity, look and aura
 *  given, the bars and controllers whole, and the forms whole when given. */
export type SharedTokenUpdatePo = Readonly<{
  look: CharacterLookChangesPo;
  bars: readonly CharacterBarInputPo[];
  controllerIds: readonly string[];
  forms?: readonly TokenFormInputPo[];
  barPhases?: TokenUpdatePo['barPhases'];
}>;

/** What it writes on the token: size, sight, light, flips and the shown form. */
export type OwnTokenUpdatePo = Readonly<{ fields: Partial<TokenFieldsPo> }>;

/** A `token:update` of a linked token, split: the identity, look, aura, bars, controllers and
 *  forms go to its character, the rest (the shown form included) stays on the token.
 *
 *  Example: `const { shared, own } = splitUpdate(update)` */
export function splitUpdate(
  update: TokenUpdatePo,
): Readonly<{ shared: SharedTokenUpdatePo; own: OwnTokenUpdatePo }> {
  const { name, initials, side, imageAssetId, frame, ...rest } = update.fields;
  const { auraKind, auraRadius, auraColor, auraEffect, auraImageAssetId, auraOpacity, ...more } =
    rest;
  const { auraImageShape, framingX, framingY, framingZoom, ...own } = more;
  const aura = { auraKind, auraRadius, auraColor, auraEffect, auraImageAssetId, auraOpacity };
  const framing = { framingX, framingY, framingZoom };
  const identity = { name, initials, side, imageAssetId, frame, ...framing };
  const look = definedOf({ ...identity, ...aura, auraImageShape });
  const { bars, controllerIds } = update;
  const forms = update.forms === undefined ? {} : { forms: update.forms };
  const phases = update.barPhases === undefined ? {} : { barPhases: update.barPhases };
  const shared = { look, bars, controllerIds, ...forms, ...phases };
  return { shared, own: { fields: definedOf(own) } };
}

function tokenBarOf(bar: CharacterBarPo, tokenId: string): TokenBarPo {
  const { id, position, label, current, max, temp, color, visibility, display } = bar;
  return { id, tokenId, position, label, current, max, temp, color, visibility, display };
}

function framingColumnsOfRow({ framingX, framingY, framingZoom }: TokenFramingPo): TokenFramingPo {
  return { framingX, framingY, framingZoom };
}

function auraColumnsOf(token: TokenAuraPo): TokenAuraPo {
  const { auraKind, auraRadius, auraColor, auraEffect, auraImageAssetId, auraOpacity } = token;
  const { auraImageShape } = token;
  return {
    auraKind,
    auraRadius,
    auraColor,
    auraEffect,
    auraImageAssetId,
    auraOpacity,
    auraImageShape,
  };
}

function definedOf<T extends object>(fields: T): Partial<T> {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as Partial<T>;
}
