import type { CustomDieFaceDto, CustomDieShapeDto, MemberColorDto } from '@lorkarium/contracts';

/** A die of the table as the roll reads it: the code the notation names, the shape thrown and the
 *  faces copied into the event. */
export type DiceCatalogDie = Readonly<{
  code: string;
  name: string;
  shape: CustomDieShapeDto;
  faces: readonly CustomDieFaceDto[];
}>;

/** A symbol of the table: the tally cancels it with `cancelsSymbolId`. */
export type DiceCatalogSymbol = Readonly<{
  id: string;
  name: string;
  color: MemberColorDto;
  cancelsSymbolId: string | null;
}>;

/** The dice system of one table, read whole for a roll that names a custom die. */
export type DiceCustomCatalog = Readonly<{
  dice: readonly DiceCatalogDie[];
  symbols: readonly DiceCatalogSymbol[];
}>;

/** The custom dice and symbols of a table, oldest first; the custom dice DAO meets it as is.
 *
 *  Example: `const dice = await catalog.listOf(campaignId)` */
export interface DiceCustomCatalogPort {
  listOf(campaignId: string): Promise<readonly DiceCatalogDie[]>;
  symbolsOf(campaignId: string): Promise<readonly DiceCatalogSymbol[]>;
}
