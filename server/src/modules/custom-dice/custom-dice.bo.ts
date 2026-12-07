import {
  CUSTOM_DICE_MAX,
  CUSTOM_DIE_SYMBOLS_MAX,
  type CustomDieFaceDto,
  type CustomDieShapeDto,
} from '@lorkarium/contracts';
import {
  requireCustomDie,
  requireSymbolPairs,
  type CustomDieDefinition,
  type CustomDieSymbol,
} from '@lorkarium/game-core';
import { AssetNotFoundError } from '../assets/assets.error';
import type { AssetPo } from '../assets/assets.po';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CustomDieSymbolWrite } from './custom-dice.dao';
import {
  CustomDiceLimitError,
  CustomDieCodeTakenError,
  CustomDieNotFoundError,
  InvalidCustomDieError,
  InvalidSymbolPairError,
  SymbolLimitError,
  SymbolNameTakenError,
  SymbolNotFoundError,
} from './custom-dice.error';
import type { CustomDiePo, CustomDieSymbolPo } from './custom-dice.po';

/** The catalog of one table as read under its lock: dice and symbols, oldest first. */
export type CustomDiceTable = Readonly<{
  campaignId: string;
  dice: readonly CustomDiePo[];
  symbols: readonly CustomDieSymbolPo[];
}>;

export type CustomDieDraft = Readonly<{
  code: string;
  shape: CustomDieShapeDto;
  faces: readonly CustomDieFaceDto[];
}>;

/** A symbol of the table rewritten whole because its pair changed. */
export type SymbolPairWrite = Readonly<{ id: string; write: CustomDieSymbolWrite }>;

/** The symbol as the game-core's rules read it.
 *
 *  Example: `requireSymbolPairs(symbols.map(toCoreSymbol))` */
export function toCoreSymbol(
  po: Pick<CustomDieSymbolPo, 'id' | 'name' | 'cancelsSymbolId'>,
): CustomDieSymbol {
  return { id: po.id, name: po.name, cancels: po.cancelsSymbolId };
}

/** Each image the faces show, once.
 *
 *  Example: `faceImageIdsOf(die.faces) // ['8495a6b7-…']` */
export function faceImageIdsOf(faces: readonly CustomDieFaceDto[]): string[] {
  const ids = faces.map((face) => face.imageAssetId).filter((id): id is string => id !== null);
  return [...new Set(ids)];
}

/** The rules of a table's catalog, over what its lock read: who edits it, the codes and names
 *  unique without case, the technical ceilings, the die the game-core accepts, the pair written
 *  on both symbols and the face images (`die_face` of the same table). No I/O.
 *
 *  Example: `new CustomDiceBo({ campaignId, dice, symbols }).requireFreeCode('F')` */
export class CustomDiceBo {
  constructor(private readonly table: CustomDiceTable) {}

  /** Only a master (the owner or a co-master) edits the catalog; every member rolls. */
  static requireManager(access: CampaignAccessBo, action: string): void {
    access.requireMaster(action);
  }

  get diceCount(): number {
    return this.table.dice.length;
  }

  requireDie(draft: CustomDieDraft): CustomDieDefinition {
    const symbols = this.table.symbols.map(toCoreSymbol);
    try {
      return requireCustomDie(draft, symbols);
    } catch (error) {
      if (error instanceof RangeError) throw new InvalidCustomDieError(error.message);
      throw error;
    }
  }

  requireFreeCode(code: string): void {
    const taken = this.table.dice.some((die) => sameText(die.code, code));
    if (taken) throw new CustomDieCodeTakenError(this.table.campaignId, code);
  }

  requireDieRoom(): void {
    if (this.diceCount >= CUSTOM_DICE_MAX) throw new CustomDiceLimitError(this.diceCount);
  }

  /** The die with how many dice of the table were born before it: what the plan ranks. */
  dieOf(dieId: string): { die: CustomDiePo; rank: number } {
    const rank = this.table.dice.findIndex((die) => die.id === dieId);
    const die = this.table.dice[rank];
    if (!die) throw new CustomDieNotFoundError(this.table.campaignId, dieId);
    return { die, rank };
  }

  requireSymbolRoom(): void {
    const stored = this.table.symbols.length;
    if (stored >= CUSTOM_DIE_SYMBOLS_MAX) throw new SymbolLimitError(stored);
  }

  /** `exceptId`: the symbol being renamed keeps its own name. */
  requireFreeSymbolName(name: string, exceptId: string | null): void {
    const taken = this.table.symbols.some((s) => s.id !== exceptId && sameText(s.name, name));
    if (taken) throw new SymbolNameTakenError(this.table.campaignId, name.trim());
  }

  symbolOf(symbolId: string): CustomDieSymbolPo {
    const symbol = this.table.symbols.find((row) => row.id === symbolId);
    if (!symbol) throw new SymbolNotFoundError(this.table.campaignId, symbolId);
    return symbol;
  }

  /** The other symbols to rewrite so the pair of `symbolId` holds on both sides: the new partner
   *  points back to it, the old one points nowhere. A partner of another table, the symbol
   *  itself or one already paired with a third is INVALID_SYMBOL_PAIR.
   *
   *  Example: `rules.pairWrites(falhaId, sucessoId) // [{ id: sucessoId, write: { …, cancelsSymbolId: falhaId } }]` */
  pairWrites(symbolId: string, cancels: string | null): SymbolPairWrite[] {
    if (cancels !== null) this.requirePartnerFree(symbolId, cancels);
    const others = this.table.symbols.filter((symbol) => symbol.id !== symbolId);
    const next = others.map((symbol) => ({
      ...symbol,
      cancelsSymbolId: pairAfter(symbol, symbolId, cancels),
    }));
    requirePairs([...next.map(toCoreSymbol), { id: symbolId, name: symbolId, cancels }]);
    return next
      .filter((symbol, index) => symbol.cancelsSymbolId !== others[index]?.cancelsSymbolId)
      .map(({ id, name, color, cancelsSymbolId }) => ({
        id,
        write: { name, color, cancelsSymbolId },
      }));
  }

  /** The images of the faces, each a `die_face` asset of this table; else ASSET_NOT_FOUND. */
  requireFaceImages(faces: readonly CustomDieFaceDto[], found: readonly AssetPo[]): string[] {
    const usable = new Set(
      found
        .filter(
          (asset) => asset.campaignId === this.table.campaignId && asset.purpose === 'die_face',
        )
        .map((asset) => asset.id),
    );
    const wanted = faceImageIdsOf(faces);
    const missing = wanted.find((id) => !usable.has(id));
    if (missing !== undefined) throw new AssetNotFoundError(missing);
    return wanted;
  }

  private requirePartnerFree(symbolId: string, cancels: string): void {
    if (cancels === symbolId) return;
    const partner = this.table.symbols.find((symbol) => symbol.id === cancels);
    if (!partner) {
      const detail = `symbol ${symbolId} cancels ${cancels}: expected a symbol of table ${this.table.campaignId}`;
      throw new InvalidSymbolPairError(detail);
    }
    const current = partner.cancelsSymbolId;
    if (current === null || current === symbolId) return;
    const detail = `symbol ${cancels} already cancels ${current}: expected a symbol without a pair`;
    throw new InvalidSymbolPairError(detail);
  }
}

// What `symbol` cancels once `symbolId` cancels `cancels`.
function pairAfter(
  symbol: CustomDieSymbolPo,
  symbolId: string,
  cancels: string | null,
): string | null {
  if (symbol.id === cancels) return symbolId;
  if (symbol.cancelsSymbolId === symbolId) return null;
  return symbol.cancelsSymbolId;
}

function requirePairs(symbols: readonly CustomDieSymbol[]): void {
  try {
    requireSymbolPairs(symbols);
  } catch (error) {
    if (error instanceof RangeError) throw new InvalidSymbolPairError(error.message);
    throw error;
  }
}

function sameText(stored: string, asked: string): boolean {
  return stored.trim().toLowerCase() === asked.trim().toLowerCase();
}
