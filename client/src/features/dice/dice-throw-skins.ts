import type { DiceRolledDto, RolledDieDto } from '@lorkarium/contracts';
import { customFaceSkinOf, type CustomFaceSkin, type DiceThrow } from '@lorkarium/dice-renderer';

type SkinnedRoll = Pick<DiceRolledDto, 'parts' | 'throw' | 'customDice' | 'customSymbols'>;

/** The roll's throw with each model of a die of the table wearing the skin of the faces of the
 *  roll's copy (the copy, not the catalog: editing the die later never repaints a roll). A roll
 *  without them gives its throw back as it is; no throw, `null`.
 *
 *  Example: `renderer.show({ rollId, throw: skinnedThrowOf(event), appearance })` */
export function skinnedThrowOf(roll: SkinnedRoll): DiceThrow | null {
  const diceThrow = roll.throw;
  if (diceThrow === null) return null;
  const skins = modelSkinsOf(roll);
  if (skins.size === 0) return diceThrow;
  const models = diceThrow.models.map((model, index) => {
    const faces = skins.get(index);
    return faces === undefined ? model : { ...model, faces };
  });
  return { ...diceThrow, models };
}

function modelSkinsOf(roll: SkinnedRoll): Map<number, readonly CustomFaceSkin[]> {
  const symbols = roll.customSymbols ?? [];
  const skinsByCopy = (roll.customDice ?? []).map((copy) =>
    copy.faces.map((face) => customFaceSkinOf(face, symbols)),
  );
  const skins = new Map<number, readonly CustomFaceSkin[]>();
  for (const die of roll.parts.flatMap((part) => part.dice)) {
    const faces = skinsOf(die, skinsByCopy);
    if (faces !== null) for (const model of die.model ?? []) skins.set(model, faces);
  }
  return skins;
}

function skinsOf(
  die: RolledDieDto,
  skinsByCopy: readonly (readonly CustomFaceSkin[])[],
): readonly CustomFaceSkin[] | null {
  if (die.custom === undefined) return null;
  return skinsByCopy[die.custom.die] ?? null;
}
