import { z } from 'zod';
import { memberColorDto } from '../account/username.dto';

// Repeats the game-core's `CUSTOM_DIE_LIMITS` (`custom-die.ts`): contracts depends only on zod.

/** Custom dice one table keeps at most: the technical ceiling, the grid of Amigo do Dono. */
export const CUSTOM_DICE_MAX = 50;
/** Symbols of one table's list at most. */
export const CUSTOM_DIE_SYMBOLS_MAX = 30;
export const CUSTOM_DIE_SYMBOL_NAME_MAX_LENGTH = 24;
export const CUSTOM_DIE_NAME_MAX_LENGTH = 32;
export const CUSTOM_DIE_LABEL_MAX_LENGTH = 3;
export const CUSTOM_DIE_OPTIONS_MAX = 2;
export const CUSTOM_DIE_SYMBOL_COUNT_MAX = 9;
export const CUSTOM_DIE_VALUE_MIN = -99;
export const CUSTOM_DIE_VALUE_MAX = 99;
// The d20 has the most faces; the exact count per shape is the server's rule (game-core).
export const CUSTOM_DIE_FACES_MAX = 20;

/** The shapes a custom die is drawn on: the polyhedra with physics, without the d100. */
export const CUSTOM_DIE_SHAPES = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
export const customDieShapeDto = z.enum(CUSTOM_DIE_SHAPES);
export type CustomDieShapeDto = z.infer<typeof customDieShapeDto>;

const CUSTOM_DIE_CODE = /^[A-Za-z][A-Za-z0-9]{0,7}$/;

/** The code of a die in the notation (`4dF`, `2dL8`): a letter then up to 7 letters or digits.
 *  Unique without case in the table (the server checks), fixed after creation.
 *
 *  Example: `customDieCodeDto.parse('L8') // 'L8'` */
export const customDieCodeDto = z.string().regex(CUSTOM_DIE_CODE, {
  error: (issue) =>
    `die code ${JSON.stringify(issue.input)}: expected a letter then up to 7 letters or digits`,
});

const symbolNameDto = z.string().trim().min(1).max(CUSTOM_DIE_SYMBOL_NAME_MAX_LENGTH);
const dieNameDto = z.string().trim().min(1).max(CUSTOM_DIE_NAME_MAX_LENGTH);

const symbolFields = {
  name: symbolNameDto,
  color: memberColorDto,
  /** The symbol this one cancels 1 to 1 (Sucesso × Falha); the pair holds both ways. */
  cancels: z.uuid().nullable(),
};

/** A symbol of the table's list, which faces give and the result tallies.
 *
 *  Example: `customDieSymbolDto.parse({ id, name: 'Sucesso', color: 'gold', cancels: falhaId })` */
export const customDieSymbolDto = z.strictObject({ id: z.uuid(), ...symbolFields });
export type CustomDieSymbolDto = z.infer<typeof customDieSymbolDto>;

/** One option of a face: symbols with their count (×2 = count 2) and a value summed to the total.
 *
 *  Example: `customDieOptionDto.parse({ symbols: [], value: 1 }) // the + of a Fate die` */
export const customDieOptionDto = z.strictObject({
  symbols: z
    .array(
      z.strictObject({
        symbolId: z.uuid(),
        count: z.number().int().min(1).max(CUSTOM_DIE_SYMBOL_COUNT_MAX),
      }),
    )
    .max(CUSTOM_DIE_SYMBOLS_MAX),
  value: z.number().int().min(CUSTOM_DIE_VALUE_MIN).max(CUSTOM_DIE_VALUE_MAX).nullable(),
});
export type CustomDieOptionDto = z.infer<typeof customDieOptionDto>;

/** A face: label, optional image (asset `die_face`) and 0 to 2 options; 2 = a mixed face, the
 *  roller picks one after the result. `hidesCount`: no ×2 mark on the face (its label says it);
 *  absent = shown, as on the faces saved before it.
 *
 *  Example: `customDieFaceDto.parse({ label: '+', imageAssetId: null, options: [{ symbols: [], value: 1 }] })` */
export const customDieFaceDto = z.strictObject({
  label: z.string().trim().max(CUSTOM_DIE_LABEL_MAX_LENGTH),
  imageAssetId: z.uuid().nullable(),
  options: z.array(customDieOptionDto).max(CUSTOM_DIE_OPTIONS_MAX),
  hidesCount: z.boolean().optional(),
});
export type CustomDieFaceDto = z.infer<typeof customDieFaceDto>;

const customDieFacesDto = z.array(customDieFaceDto).max(CUSTOM_DIE_FACES_MAX);

/** A die of the table. `planLocked`: past the owner's plan (`customDice`), read only but rollable.
 *
 *  Example: `customDieDto.parse({ id, code: 'F', name: 'Fate', shape: 'd6', faces, planLocked: false })` */
export const customDieDto = z.strictObject({
  id: z.uuid(),
  code: customDieCodeDto,
  name: dieNameDto,
  shape: customDieShapeDto,
  faces: customDieFacesDto,
  planLocked: z.boolean(),
});
export type CustomDieDto = z.infer<typeof customDieDto>;

/** Answer of `GET /api/campaigns/:campaignId/custom-dice` and the body of `customDice:changed`:
 *  the whole list, small enough to travel at once.
 *
 *  Example: `customDiceCatalogDto.parse({ symbols: [], dice: [] })` */
export const customDiceCatalogDto = z.strictObject({
  symbols: z.array(customDieSymbolDto).max(CUSTOM_DIE_SYMBOLS_MAX),
  dice: z.array(customDieDto).max(CUSTOM_DICE_MAX),
});
export type CustomDiceCatalogDto = z.infer<typeof customDiceCatalogDto>;

/** Body of `POST /api/campaigns/:campaignId/custom-dice`; the table comes from the route.
 *
 *  Example: `createCustomDieRequestDto.parse({ code: 'F', name: 'Fate', shape: 'd6', faces })` */
export const createCustomDieRequestDto = z.strictObject({
  code: customDieCodeDto,
  name: dieNameDto,
  shape: customDieShapeDto,
  faces: customDieFacesDto,
});
export type CreateCustomDieRequestDto = z.infer<typeof createCustomDieRequestDto>;

/** Body of the `PATCH` of one die: rename and/or replace the faces; code and shape are fixed.
 *
 *  Example: `updateCustomDieRequestDto.parse({ name: 'Fudge' })` */
export const updateCustomDieRequestDto = z
  .strictObject({ name: dieNameDto.optional(), faces: customDieFacesDto.optional() })
  .superRefine((changes, context) => {
    if (changes.name !== undefined || changes.faces !== undefined) return;
    context.addIssue({
      code: 'custom',
      message: 'changes is empty; expected at least one of name, faces',
    });
  });
export type UpdateCustomDieRequestDto = z.infer<typeof updateCustomDieRequestDto>;

/** Body of `POST …/custom-dice/symbols`.
 *
 *  Example: `createCustomDieSymbolRequestDto.parse({ name: 'Falha', color: 'violet', cancels: sucessoId })` */
export const createCustomDieSymbolRequestDto = z.strictObject(symbolFields);
export type CreateCustomDieSymbolRequestDto = z.infer<typeof createCustomDieSymbolRequestDto>;

/** Body of the `PUT` of one symbol: replaced whole.
 *
 *  Example: `updateCustomDieSymbolRequestDto.parse({ name: 'Falha', color: 'rose', cancels: null })` */
export const updateCustomDieSymbolRequestDto = z.strictObject(symbolFields);
export type UpdateCustomDieSymbolRequestDto = z.infer<typeof updateCustomDieSymbolRequestDto>;

/** Params of the routes of one die and of one symbol. */
export const customDieParamsDto = z.strictObject({ campaignId: z.uuid(), customDieId: z.uuid() });
export const customDieSymbolParamsDto = z.strictObject({
  campaignId: z.uuid(),
  symbolId: z.uuid(),
});

export const CUSTOM_DICE_EVENTS = { changed: 'customDice:changed' } as const;

/** `customDice:changed` (to the whole table): the catalog after any write.
 *
 *  Example: `customDiceChangedDto.parse({ campaignId, catalog, at })` */
export const customDiceChangedDto = z.strictObject({
  campaignId: z.uuid(),
  catalog: customDiceCatalogDto,
  at: z.iso.datetime(),
});
export type CustomDiceChangedDto = z.infer<typeof customDiceChangedDto>;

/** Server → table events of the custom dice, for the Socket.IO generics. */
export type CustomDiceServerEvents = {
  [CUSTOM_DICE_EVENTS.changed]: (event: CustomDiceChangedDto) => void;
};
