import type { DieKind, MemberColor } from '@lorkarium/game-core';
import type { ColorBand } from './face-color-bands';

/** The renderer's own shape of a roll, so the package stands alone (no contracts): the app's
 *  validated DTOs fit it structurally and pass straight through. */

/** A palette name or a normalized custom `#rrggbb`.
 *
 *  Example: `const color: DiceColor = 'rose'` */
export type DiceColor = MemberColor | `#${string}`;

/** One recorded die: its shape, when its wave is thrown and settles (ms on the throw's clock)
 *  and the quantized poses, 7 integers per frame. `faces` paints a custom die, one skin per
 *  face in value order (index 0 = the face of value 1); absent, the numbers.
 *
 *  Example: `{ kind: 'd20', startMs: 0, settleMs: 2400, frames }` */
export interface DiceThrowModel {
  readonly kind: DieKind;
  readonly startMs: number;
  readonly settleMs: number;
  readonly frames: readonly number[];
  readonly faces?: readonly CustomFaceSkin[] | undefined;
}

/** The recorded throw to replay: the roller's box aspect, the frame step and one model per die.
 *
 *  Example: `{ aspect: 1.78, frameMs: 1000 / 30, models: [d20Model] }` */
export interface DiceThrow {
  readonly aspect: number;
  readonly frameMs: number;
  readonly models: readonly DiceThrowModel[];
}

/** How the roller's dice look: the color, the texture (`null` = the color) and the number color
 *  (`null` = the look decides).
 *
 *  Example: `{ color: 'rose', textureId: null, numberColor: null }` */
export interface DiceAppearance {
  readonly color: DiceColor;
  readonly textureId: string | null;
  readonly numberColor: `#${string}` | null;
}

/** A table symbol as the skin needs it: the id the faces cite and its color.
 *
 *  Example: `{ id: sucessoId, color: 'gold' }` */
export interface CustomSymbolInput {
  readonly id: string;
  readonly color: DiceColor;
}

/** A face of a custom die as the catalog sends it: label, optional image asset and 0 to 2
 *  options of symbols with their count and a value (the value plays no part in the drawing);
 *  `hidesCount` drops the count mark.
 *
 *  Example: `{ label: '+', imageAssetId: null, options: [{ symbols: [], value: 1 }] }` */
export interface CustomFaceInput {
  readonly label: string;
  readonly imageAssetId: string | null;
  readonly options: readonly {
    readonly symbols: readonly { readonly symbolId: string; readonly count: number }[];
    readonly value: number | null;
  }[];
  readonly hidesCount?: boolean;
}

/** How one face of a custom die is painted: its color bands (`faceColorBandsOf`: each color
 *  its share of the face, `null` = the die's own color), the label, the count mark (`×2` when
 *  2; 1 = none) and the image asset (`null` = none).
 *
 *  Example: `{ bands: [{ color: 'gold', fraction: 1, rank: 0 }], label: 'S', times: 2, imageId: null }` */
export interface CustomFaceSkin {
  readonly bands: readonly ColorBand[];
  readonly label: string;
  readonly times: number;
  readonly imageId: string | null;
}
