import { z } from 'zod';
import { boardEventShape } from './board-event.dto';
import { firstRepeated } from './token-id-group.dto';

/** Phases one list keeps at most (the token's own, or one form's). */
export const BAR_PHASES_MAX = 8;

/** One phase of the main bar: from the next threshold up to `upTo`% of it the token shows this
 *  image instead of its usual art (game-core `barPhaseImageOf`). `null` = the image was deleted:
 *  the usual art; an edit may send it back as it came.
 *
 *  Example: `barPhaseDto.parse({ upTo: 50, imageAssetId })` */
export const barPhaseDto = z.strictObject({
  upTo: z.number().int().min(0).max(100),
  imageAssetId: z.uuid().nullable(),
});
export type BarPhaseDto = z.infer<typeof barPhaseDto>;

/** The phases of one list, up to 8, refusing the same threshold twice. Only the masters and the
 *  token's controllers receive it; the others get `[]` (the thresholds would tell a hidden bar).
 *
 *  Example: `barPhasesDto.parse([{ upTo: 50, imageAssetId: hurt }, { upTo: 20, imageAssetId: rage }])` */
export const barPhasesDto = z
  .array(barPhaseDto)
  .max(BAR_PHASES_MAX)
  .superRefine((phases, context) => {
    const repeated = firstRepeated(phases.map((phase) => String(phase.upTo)));
    if (repeated === undefined) return;
    context.addIssue({
      code: 'custom',
      message: `phase upTo ${repeated} appears more than once; expected distinct percents`,
    });
  });
export type BarPhasesDto = z.infer<typeof barPhasesDto>;

/** The image one token shows for its phase now (`null` = its usual art); the same for everyone. */
export const tokenPhaseImageDto = z.strictObject({
  tokenId: z.uuid(),
  phaseImageAssetId: z.uuid().nullable(),
});
export type TokenPhaseImageDto = z.infer<typeof tokenPhaseImageDto>;

/** A linked token's phase image as the character event carries it, with the form it was worked
 *  out for: the client takes it only while the token still shows that form (a grid event may
 *  have changed it since).
 *
 *  Example: `linkedPhaseImageDto.parse({ tokenId, activeFormId: null, phaseImageAssetId })` */
export const linkedPhaseImageDto = tokenPhaseImageDto.extend({ activeFormId: z.uuid().nullable() });
export type LinkedPhaseImageDto = z.infer<typeof linkedPhaseImageDto>;

/** `token:phaseImagesChanged`: a write moved these tokens of the grid into another phase (or out
 *  of every one), in the version of that write. Only the tokens whose image changed.
 *
 *  Example: `tokenPhaseImagesChangedDto.parse(event).changes[0]?.phaseImageAssetId` */
export const tokenPhaseImagesChangedDto = z.strictObject({
  ...boardEventShape,
  // 500 = TOKENS_PER_SCENE_MAX, written out: token.dto imports this file.
  changes: z.array(tokenPhaseImageDto).min(1).max(500),
});
export type TokenPhaseImagesChangedDto = z.infer<typeof tokenPhaseImagesChangedDto>;
