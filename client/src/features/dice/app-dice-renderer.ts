import {
  createThreeDiceRenderer,
  type DiceLook,
  type DiceRenderer,
} from '@lorkarium/dice-renderer';
import { diceNumberColorOf } from '@/lib/dice-number-color';
import { diceTextureUrlOf } from '@/lib/dice-texture-url';
import { memberColorNumber } from '@/lib/member-color';
import { assetUrlOf } from '@/services/assets-api';

/** The app's dice: the profile palette, the contrast rule of the numbers, the uploaded
 *  textures and the faces' images (`die_face` assets) under `/api`. */
export const APP_DICE_LOOK: DiceLook = {
  colorHex: memberColorNumber,
  numberColorOf: diceNumberColorOf,
  textureUrlOf: diceTextureUrlOf,
  faceImageUrlOf: assetUrlOf,
};

/** The 3D dice of the app over the whole window. Imported by `import()` only, so the
 *  renderer and three.js stay out of the first bundle.
 *
 *  Example: `import('@/features/dice/app-dice-renderer').then((m) => m.createAppDiceRenderer())` */
export function createAppDiceRenderer(): Promise<DiceRenderer> {
  return createThreeDiceRenderer({ look: APP_DICE_LOOK });
}
