import { z } from 'zod';
import {
  barChangeDto,
  MAX_BARS_PER_TOKEN,
  TOKEN_NAME_MAX_LENGTH,
  tokenBarDto,
} from '../board/token.dto';
import { ASSET_MAX_BYTES, assetMimeTypeDto } from '../assets/asset.dto';
import { CHARACTER_NAME_MAX } from '../board/character.dto';
import { characterStatDto } from '../board/character-fields.dto';
import {
  diceRollLabelDto,
  diceRollPartDto,
  diceVisibilityDto,
  customDieTallyDto,
  dieStatusDto,
} from '../dice/dice.dto';
import { SAVED_ROLLS_MAX, savedRollDto } from '../dice/saved-roll.dto';
import {
  CUSTOM_DICE_MAX,
  CUSTOM_DIE_FACES_MAX,
  customDiceCatalogDto,
  customDieCodeDto,
  customDieDto,
  customDieFaceDto,
} from '../dice/custom-die.dto';
import { diceChoicePartsDto, diceChoicePicksDto } from '../dice/dice-choice.dto';
import { createSheetBarResponseDto, sheetBarCostDto, sheetBarCreationDto } from './sheet.dto';
import { sheetFrameDocumentResultDtos } from './sheet-bridge-documents.dto';
import {
  sheetValuePathPatchesDto,
  sheetValueProblem,
  sheetValuesDto,
  sheetValuesPatchDto,
  type SheetValueDto,
} from './sheet-values.dto';
import { utf8Length } from '../utf8-length';

export const SHEET_BRIDGE_REQUEST_ID_MAX_LENGTH = 64;
/** The most JSON (UTF-8 bytes) one sheet's view state may take: a tab and a scroll, not data. */
export const SHEET_VIEW_MAX_BYTES = 4096;
export const SHEET_BRIDGE_ERROR_MESSAGE_MAX_LENGTH = 500;
/** The longest bar reference (`bars.adjust`'s name or id) the frame may send. */
export const SHEET_BRIDGE_BAR_REFERENCE_MAX_LENGTH = 64;

/** Chosen by the frame's SDK (a counter is enough): it only pairs a `result`/`error` with its
 *  request, so it never needs to be unique beyond one frame. */
export const sheetBridgeRequestIdDto = z
  .string()
  .regex(new RegExp(`^[A-Za-z0-9_-]{1,${SHEET_BRIDGE_REQUEST_ID_MAX_LENGTH}}$`));

const requestShape = { requestId: sheetBridgeRequestIdDto };

/** What a line of the sheet's console says it is (`console.debug` keeps its own level). */
export const SHEET_CONSOLE_LEVELS = ['log', 'info', 'warn', 'error', 'debug'] as const;
export const sheetConsoleLevelDto = z.enum(SHEET_CONSOLE_LEVELS);
export type SheetConsoleLevelDto = z.infer<typeof sheetConsoleLevelDto>;
/** The longest text of one console line; the frame cuts longer ones before sending. */
export const SHEET_CONSOLE_MESSAGE_MAX_LENGTH = 2000;
/** How many srcdoc positions (the error's stack, top first) one line may carry. */
export const SHEET_CONSOLE_POSITIONS_MAX = 8;
const SRCDOC_POSITION_MAX = 10_000_000;

/** A line and column of the frame's srcdoc (1-based line, as the browser reports it). */
export const sheetConsolePositionDto = z.strictObject({
  line: z.int().min(1).max(SRCDOC_POSITION_MAX),
  column: z.int().min(0).max(SRCDOC_POSITION_MAX),
});
export type SheetConsolePositionDto = z.infer<typeof sheetConsolePositionDto>;

const consoleShapes = [
  z.strictObject({
    type: z.literal('console'),
    level: sheetConsoleLevelDto,
    message: z.string().max(SHEET_CONSOLE_MESSAGE_MAX_LENGTH),
    at: z.array(sheetConsolePositionDto).max(SHEET_CONSOLE_POSITIONS_MAX),
  }),
  z.strictObject({ type: z.literal('console.dropped'), count: z.int().min(1).max(1_000_000_000) }),
] as const;

function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

// The frame's realm has its own ArrayBuffer, so `instanceof` would refuse a cloned buffer.
const arrayBufferDto = z.custom<ArrayBuffer>(isArrayBuffer).superRefine((bytes, context) => {
  if (bytes.byteLength <= ASSET_MAX_BYTES) return;
  context.addIssue({
    code: 'custom',
    message: `image has ${bytes.byteLength} bytes; expected at most ${ASSET_MAX_BYTES}`,
  });
});

/** Image bytes and their type, as they cross the port either way (no URL: an opaque origin has
 *  no cookie). */
export const sheetFrameImageDto = z.strictObject({ type: assetMimeTypeDto, bytes: arrayBufferDto });
export type SheetFrameImageDto = z.infer<typeof sheetFrameImageDto>;

// Any image a sheet sends may be a GIF: a sheet image keeps it animated, a portrait (a token
// asset) keeps its first frame; the server decides from the bytes either way.
const uploadImageDto = z.strictObject({ type: assetMimeTypeDto, bytes: arrayBufferDto });

const characterStatsFields = ['armorClass', 'difficultyClass'] as const;

/** The card numbers a sheet writes (`character.set`): AC and DC only, a whole number each. */
const characterStatsChangesDto = z
  .strictObject({
    armorClass: characterStatDto('armorClass').unwrap().optional(),
    difficultyClass: characterStatDto('difficultyClass').unwrap().optional(),
  })
  .refine(
    (changes) => characterStatsFields.some((field) => changes[field] !== undefined),
    `changes is empty; expected at least one of ${characterStatsFields.join(', ')}`,
  );

const barReferenceDto = z.string().min(1).max(SHEET_BRIDGE_BAR_REFERENCE_MAX_LENGTH);

function refusedView(context: z.RefinementCtx, message: string): never {
  context.addIssue({ code: 'custom', message });
  return z.NEVER;
}

function parsedView(input: unknown, context: z.RefinementCtx): SheetValueDto {
  const problem = sheetValueProblem(input);
  if (problem) return refusedView(context, problem);
  const json = JSON.stringify(input);
  const bytes = utf8Length(json);
  if (bytes > SHEET_VIEW_MAX_BYTES)
    return refusedView(
      context,
      `view has ${bytes} bytes of JSON; expected at most ${SHEET_VIEW_MAX_BYTES}`,
    );
  return JSON.parse(json) as SheetValueDto;
}

/** The view state of who looks at a sheet (its tab, its scroll): any JSON value with the keys and
 *  depth of the values, up to `SHEET_VIEW_MAX_BYTES`; a fresh copy. Never stored by the server.
 *
 *  Example: `sheetViewDto.parse({ aba: 'origem', rolagem: 120 })` */
export const sheetViewDto = z.unknown().transform(parsedView);
export type SheetViewDto = SheetValueDto;

/** Frame → host, over the `MessagePort`. No `tokenId`, `campaignId` or `sheetId`: the host
 *  knows which sheet the frame is and the server resolves the token. `bars.adjust` names the bar
 *  by its id or by its label (the host resolves it to the id the server takes). `console` and
 *  `console.dropped` carry the frame's console, `shortcut` a key pressed in it (no `requestId`:
 *  the host never answers them).
 *
 *  Example: `sheetFrameMessageDto.parse({ type: 'bars.adjust', requestId: '3', bar: 'PV', change: { op: 'add', amount: -5 } })` */
export const sheetFrameMessageDto = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready'), ...requestShape }),
  z.strictObject({
    type: z.literal('bars.adjust'),
    ...requestShape,
    bar: barReferenceDto,
    change: barChangeDto,
  }),
  z.strictObject({
    type: z.literal('bars.spend'),
    ...requestShape,
    costs: z
      .array(z.strictObject({ bar: barReferenceDto, amount: sheetBarCostDto.shape.amount }))
      .min(1)
      .max(MAX_BARS_PER_TOKEN),
  }),
  z.strictObject({ type: z.literal('bars.create'), ...requestShape, bar: sheetBarCreationDto }),
  z.strictObject({
    type: z.literal('dice.roll'),
    ...requestShape,
    expression: diceRollPartDto.shape.expression,
    label: diceRollLabelDto.optional(),
    visibility: diceVisibilityDto.default('public'),
  }),
  // The tray of the room: always the tray and the saved rolls of who looks at the sheet.
  z.strictObject({
    type: z.literal('dice.tray.add'),
    ...requestShape,
    expression: diceRollPartDto.shape.expression,
    label: diceRollLabelDto.optional(),
  }),
  z.strictObject({ type: z.literal('dice.tray.addSaved'), ...requestShape, savedRollId: z.uuid() }),
  z.strictObject({ type: z.literal('dice.tray.roll'), ...requestShape }),
  z.strictObject({ type: z.literal('dice.saved.list'), ...requestShape }),
  // The mixed faces of a roll the viewer made (or any, for a master), once; the server decides.
  z.strictObject({
    type: z.literal('dice.choose'),
    ...requestShape,
    rollId: z.uuid(),
    picks: diceChoicePicksDto,
  }),
  z.strictObject({ type: z.literal('dice.custom.list'), ...requestShape }),
  z.strictObject({ type: z.literal('values.set'), ...requestShape, changes: sheetValuesPatchDto }),
  z.strictObject({
    type: z.literal('values.patch'),
    ...requestShape,
    patches: sheetValuePathPatchesDto,
  }),
  z.strictObject({
    type: z.literal('character.set'),
    ...requestShape,
    changes: characterStatsChangesDto,
  }),
  z.strictObject({ type: z.literal('character.setImage'), ...requestShape, image: uploadImageDto }),
  // Who looks keeps it in the app (the frame remounts); `null` clears it.
  z.strictObject({ type: z.literal('view.set'), ...requestShape, value: sheetViewDto }),
  z.strictObject({ type: z.literal('assets.upload'), ...requestShape, image: uploadImageDto }),
  z.strictObject({ type: z.literal('assets.read'), ...requestShape, assetId: z.uuid() }),
  // Document reads answer only public documents and `document` tabs, the same for every viewer.
  z.strictObject({ type: z.literal('documents.list'), ...requestShape }),
  z.strictObject({ type: z.literal('documents.tabs'), ...requestShape, documentId: z.uuid() }),
  z.strictObject({
    type: z.literal('documents.readTab'),
    ...requestShape,
    documentId: z.uuid(),
    tabId: z.uuid(),
  }),
  ...consoleShapes,
  // Shift+letter pressed in the frame, outside its fields: the room's keys (Shift+F, Shift+M)
  // listen on the app's window, which never hears a key once the sheet has the focus.
  z.strictObject({ type: z.literal('shortcut'), key: z.string().regex(/^[A-Za-z]$/) }),
]);
export type SheetFrameMessageDto = z.infer<typeof sheetFrameMessageDto>;
/** A console line (or the count of lines the frame dropped), with no answer from the host. */
export type SheetConsoleMessageDto = Extract<
  SheetFrameMessageDto,
  { type: 'console' | 'console.dropped' }
>;
/** Shift+letter pressed in the frame, for the host to press on the app's window. */
export type SheetShortcutMessageDto = Extract<SheetFrameMessageDto, { type: 'shortcut' }>;
/** A frame message the host answers with `result` or `error`. */
export type SheetFrameRequestDto = Exclude<
  SheetFrameMessageDto,
  SheetConsoleMessageDto | SheetShortcutMessageDto
>;
export type SheetFrameMessageInput = z.input<typeof sheetFrameMessageDto>;

/** The token as the frame sees it: name and the image bytes (the frame makes its own `blob:` URL,
 *  since the session cookie never leaves an opaque origin). */
export const sheetFrameTokenDto = z.strictObject({
  name: z.string().trim().min(1).max(TOKEN_NAME_MAX_LENGTH),
  image: sheetFrameImageDto.nullable(),
});
export type SheetFrameTokenDto = z.infer<typeof sheetFrameTokenDto>;

/** The character that holds the sheet as the frame sees it: no id (the host acts on it). */
export const sheetFrameCharacterDto = z.strictObject({
  name: z.string().trim().min(1).max(CHARACTER_NAME_MAX),
  armorClass: characterStatDto('armorClass'),
  difficultyClass: characterStatDto('difficultyClass'),
});
export type SheetFrameCharacterDto = z.infer<typeof sheetFrameCharacterDto>;

/** A custom die face as the frame sees it: label and options, no image (bytes do not cross). */
export const sheetFrameCustomFaceDto = customDieFaceDto.omit({ imageAssetId: true });
export type SheetFrameCustomFaceDto = z.infer<typeof sheetFrameCustomFaceDto>;

/** One die of a sheet's roll: what the author reads, without the 3D model indices. A custom die
 *  carries its `face` and its `custom` code, both or neither. */
export const sheetFrameRolledDieDto = z
  .strictObject({
    sides: z.number().int().min(2).max(1000),
    value: z.number().int().min(1),
    status: dieStatusDto,
    success: z.boolean().optional(),
    face: sheetFrameCustomFaceDto.optional(),
    custom: customDieCodeDto.optional(),
  })
  .refine(
    (die) => (die.face === undefined) === (die.custom === undefined),
    'custom die has only one of face, custom; expected both or neither',
  );
export type SheetFrameRolledDieDto = z.infer<typeof sheetFrameRolledDieDto>;

const sheetFrameRollPartFields = {
  expression: diceRollPartDto.shape.expression,
  total: z.number().int(),
  dice: z.array(sheetFrameRolledDieDto),
  tally: customDieTallyDto.optional(),
};

/** What `dice.roll` resolves with once the dice settle: the roll id (for `dice.choose`), the
 *  expression as rolled, its total, its dice in throw order (a `rerolled` or `dropped` die does
 *  not count in the total) and, with custom dice, the tally.
 *
 *  Example: `sheetFrameRollDto.parse({ rollId, expression: '1d20+5', total: 17, dice: [{ sides: 20, value: 12, status: 'kept' }] })` */
export const sheetFrameRollDto = z.strictObject({
  rollId: z.uuid().optional(),
  ...sheetFrameRollPartFields,
});
export type SheetFrameRollDto = z.infer<typeof sheetFrameRollDto>;

/** What `dice.tray.roll` resolves with: the roll id, the grand total and each part of the tray
 *  as rolled, in the tray's order (the loose formula first, unlabeled).
 *
 *  Example: `sheetFrameTrayRollDto.parse({ rollId, total: 25, parts: [{ label: 'Acerto', expression: '1d20', total: 17, dice }] })` */
export const sheetFrameTrayRollDto = z.strictObject({
  rollId: z.uuid().optional(),
  total: z.number().int(),
  parts: z
    .array(z.strictObject({ ...sheetFrameRollPartFields, label: z.string().nullable() }))
    .min(1),
});
export type SheetFrameTrayRollDto = z.infer<typeof sheetFrameTrayRollDto>;

/** What `dice.choose` answers: the final tally of each part of the roll (`null` without custom
 *  dice).
 *
 *  Example: `sheetFrameChoiceDto.parse({ parts: [{ tally }] })` */
export const sheetFrameChoiceDto = z.strictObject({ parts: diceChoicePartsDto });
export type SheetFrameChoiceDto = z.infer<typeof sheetFrameChoiceDto>;

/** What `dice.custom.list` answers: the table's symbols and dice, faces without their image.
 *
 *  Example: `sheetFrameCustomDiceDto.parse({ symbols, dice: [{ id, code: 'F', name: 'Fate', shape: 'd6', faces, planLocked: false }] })` */
export const sheetFrameCustomDiceDto = z.strictObject({
  symbols: customDiceCatalogDto.shape.symbols,
  dice: z
    .array(
      customDieDto.extend({ faces: z.array(sheetFrameCustomFaceDto).max(CUSTOM_DIE_FACES_MAX) }),
    )
    .max(CUSTOM_DICE_MAX),
});
export type SheetFrameCustomDiceDto = z.infer<typeof sheetFrameCustomDiceDto>;

/** What `dice.saved.list` answers: the viewer's saved rolls at the table (no owner, no dates).
 *
 *  Example: `sheetFrameSavedRollsDto.parse({ rolls: [{ id, name: 'Acerto', folderId: null, parts }] })` */
export const sheetFrameSavedRollsDto = z.strictObject({
  rolls: z.array(savedRollDto).max(SAVED_ROLLS_MAX),
});
export type SheetFrameSavedRollsDto = z.infer<typeof sheetFrameSavedRollsDto>;

/** What a `result` carries back: the new asset (`assets.upload`), the bar (`bars.create`), the
 *  bytes (`assets.read`), the roll (`dice.roll`, `dice.tray.roll`), the saved rolls
 *  (`dice.saved.list`), the tally after a choice (`dice.choose`), the table's custom dice
 *  (`dice.custom.list`) or a document read (`documents.*`). */
export const sheetBridgeResultValueDto = z.union([
  z.strictObject({ assetId: z.uuid() }),
  createSheetBarResponseDto,
  sheetFrameImageDto,
  sheetFrameRollDto,
  sheetFrameTrayRollDto,
  sheetFrameSavedRollsDto,
  sheetFrameChoiceDto,
  sheetFrameCustomDiceDto,
  ...sheetFrameDocumentResultDtos,
]);
export type SheetBridgeResultValueDto = z.infer<typeof sheetBridgeResultValueDto>;

/** Host → frame. `state` is resent whenever the token or the values change; `bars` are the
 *  viewer's own (already redacted by the server); `token` is `null` (with no bars) for a sheet
 *  with no holder; `character` is `null` but for a character's sheet; `view` is the last
 *  `view.set` of who looks (kept in the app, `null` if none); `result.value` only answers
 *  the requests that return something; `error.requestId` is `null` when the frame's message could
 *  not even be read.
 *
 *  Example: `sheetHostMessageDto.parse({ type: 'error', requestId: '3', code: 'RATE_LIMITED', message: 'Too many rolls' })` */
export const sheetHostMessageDto = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('state'),
    token: sheetFrameTokenDto.nullable(),
    bars: z.array(tokenBarDto).max(MAX_BARS_PER_TOKEN),
    values: sheetValuesDto,
    canEdit: z.boolean(),
    character: sheetFrameCharacterDto.nullable(),
    view: sheetViewDto.nullable(),
  }),
  z.strictObject({
    type: z.literal('result'),
    ...requestShape,
    value: sheetBridgeResultValueDto.optional(),
  }),
  z.strictObject({
    type: z.literal('error'),
    requestId: sheetBridgeRequestIdDto.nullable(),
    code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
    message: z.string().max(SHEET_BRIDGE_ERROR_MESSAGE_MAX_LENGTH),
  }),
]);
export type SheetHostMessageDto = z.infer<typeof sheetHostMessageDto>;
export type SheetHostMessageInput = z.input<typeof sheetHostMessageDto>;
