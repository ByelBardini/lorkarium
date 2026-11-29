import type { TokenAuraDto, TokenStyleDto } from '@lorkarium/contracts';
import { auraOpacity, auraRadius } from '@lorkarium/game-core';
import { cellsNumeric } from '../../database/cells-numeric';
import { framingColumnsOf } from './token-framing.mapper';
import type { TokenAuraPo, TokenPo, TokenStylePo } from './tokens.po';

/** The seven aura columns of a token without an aura: written whole to take one away. */
export const NO_AURA_PO: TokenAuraPo = Object.freeze({
  auraKind: null,
  auraRadius: null,
  auraColor: null,
  auraEffect: null,
  auraImageAssetId: null,
  auraOpacity: null,
  auraImageShape: null,
});

/** An aura as sent → the seven columns, the radius to the hundredth; every field the kind does not
 *  use is written null, so swapping kinds leaves nothing behind (and `null` clears all seven).
 *
 *  Example: `toTokenAuraPo({ kind: 'color', radius: 2, color: 'gold', opacity: 50 }).auraRadius // '2.00'` */
export function toTokenAuraPo(aura: TokenAuraDto | null): TokenAuraPo {
  if (aura === null) return NO_AURA_PO;
  const shape = {
    ...NO_AURA_PO,
    auraKind: aura.kind,
    auraRadius: cellsNumeric(aura.radius),
    auraOpacity: aura.opacity,
  };
  if (aura.kind === 'color') return { ...shape, auraColor: aura.color };
  if (aura.kind === 'effect') return { ...shape, auraEffect: aura.effect, auraColor: aura.color };
  return { ...shape, auraImageAssetId: aura.imageAssetId, auraImageShape: aura.shape };
}

/** The saved aura of a token, checked by the game-core rule; an image aura whose asset was
 *  deleted (set null) reads as no aura. A row outside the rule throws citing the token.
 *
 *  Example: `toTokenAuraDto(row.token) // { kind: 'effect', radius: 2, effect: 'fire', color: null, opacity: 100 }` */
export function toTokenAuraDto(token: Pick<TokenPo, 'id'> & TokenAuraPo): TokenAuraDto | null {
  const { auraKind: kind, auraColor: color, auraEffect: effect, auraImageAssetId } = token;
  if (kind === null || token.auraRadius === null || token.auraOpacity === null) return null;
  const shape = checkedShapeOf(token.id, Number(token.auraRadius), token.auraOpacity);
  if (kind === 'color') return color === null ? null : { kind, ...shape, color };
  if (kind === 'effect') return effect === null ? null : { kind, ...shape, effect, color };
  if (auraImageAssetId === null) return null;
  return {
    kind,
    ...shape,
    imageAssetId: auraImageAssetId,
    shape: token.auraImageShape ?? 'square',
  };
}

/** A restyle as sent → what the DAO writes: the look as it is, the aura as its seven columns
 *  and the framing as its three (each left out when the style does not touch it).
 *
 *  Example: `toTokenStylePo({ aura: null, flipX: true }) // { flipX: true, auraKind: null, … }` */
export function toTokenStylePo(style: TokenStyleDto): Partial<TokenStylePo> {
  const { aura, framing, ...look } = style;
  const auraColumns = aura === undefined ? {} : toTokenAuraPo(aura);
  const framingColumns = framing === undefined ? {} : framingColumnsOf(framing);
  return { ...look, ...auraColumns, ...framingColumns };
}

/** The assets a look puts on a token: its image, the image of its aura and those of its forms,
 *  each of which must be
 *  of the table (`requireAssetsOf`); a missing one is `null`/`undefined` and is skipped.
 *
 *  Example: `await requireAssetsOf(daos, campaignId, lookAssetIdsOf(command.style))` */
export function lookAssetIdsOf(
  look: Readonly<{
    imageAssetId?: string | null;
    aura?: TokenAuraDto | null;
    forms?: readonly Readonly<{ imageAssetId: string | null; phases?: readonly PhaseImage[] }>[];
    barPhases?: readonly PhaseImage[];
  }>,
): (string | null | undefined)[] {
  const auraImage = look.aura?.kind === 'image' ? look.aura.imageAssetId : null;
  const forms = look.forms ?? [];
  const formImages = forms.map(({ imageAssetId }) => imageAssetId);
  const phases = [...(look.barPhases ?? []), ...forms.flatMap(({ phases }) => phases ?? [])];
  return [
    look.imageAssetId,
    auraImage,
    ...formImages,
    ...phases.map(({ imageAssetId }) => imageAssetId),
  ];
}

type PhaseImage = Readonly<{ imageAssetId: string | null }>;

function checkedShapeOf(
  tokenId: string,
  radius: number,
  opacity: number,
): Readonly<{ radius: number; opacity: number }> {
  try {
    return { radius: auraRadius(radius), opacity: auraOpacity(opacity) };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new RangeError(`Token ${tokenId} has an invalid aura: ${why}`, { cause: error });
  }
}
