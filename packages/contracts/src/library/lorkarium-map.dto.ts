import { z } from 'zod';
import { tokenSideLengthDto } from '../board/half-cell.dto';
import { LIGHTS_PER_SCENE_MAX, lightPlacementDto } from '../board/light.dto';
import { GRID_OPACITY_MAX, SCENE_CELLS_MAX, SCENE_CELLS_MIN } from '../board/scene.dto';
import { TOKEN_NAME_MAX_LENGTH, TOKENS_PER_SCENE_MAX } from '../board/token.dto';
import { WALL_SEGMENTS_PER_SCENE_MAX, wallShapeDto, WALLS_PER_SCENE_MAX } from '../board/wall.dto';

// The `.lkmap` of the Daidalos: the same contract lives in that repository, change both together.
export const LORKARIUM_MAP_FORMAT = 'lorkarium-map';
export const LORKARIUM_MAP_FORMAT_VERSION = 1;
export const LORKARIUM_MAP_NAME_MAX_LENGTH = 120;
export const LORKARIUM_MAP_BACKGROUND_MAX_BYTES = 20 * 1024 * 1024;
const BACKGROUND_MAX_CHARACTERS = Math.ceil(LORKARIUM_MAP_BACKGROUND_MAX_BYTES / 3) * 4;
export const LORKARIUM_MAP_TOKEN_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const LORKARIUM_MAP_TOKEN_IMAGES_MAX = 100;

function integerDto(field: string, min: number, max: number) {
  return z.number().superRefine((value, context) => {
    if (Number.isInteger(value) && value >= min && value <= max) return;
    context.addIssue({
      code: 'custom',
      message: `${field} ${value} is invalid; expected an integer from ${min} to ${max}`,
    });
  });
}

export const importedGridDto = z.strictObject({
  widthCells: integerDto('widthCells', SCENE_CELLS_MIN, SCENE_CELLS_MAX),
  heightCells: integerDto('heightCells', SCENE_CELLS_MIN, SCENE_CELLS_MAX),
  visible: z.boolean(),
  opacity: integerDto('opacity', 0, GRID_OPACITY_MAX),
});
export type ImportedGridDto = z.infer<typeof importedGridDto>;

/** A map with the darkness on, or lit: an imported grid never comes with the vision off. */
export const importedVisionDto = z.enum(['dark', 'daylight'], {
  error: (issue) => `vision ${JSON.stringify(issue.input)}: expected dark or daylight`,
});

const wallFieldsDto = z.strictObject({
  kind: z.enum(['wall', 'grate', 'door'], {
    error: (issue) => `kind ${JSON.stringify(issue.input)}: expected wall, grate or door`,
  }),
  shape: z.enum(['line', 'freehand'], {
    error: (issue) => `shape ${JSON.stringify(issue.input)}: expected line or freehand`,
  }),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  points: z.array(z.tuple([z.number(), z.number()])),
  doorState: z
    .enum(['closed', 'open'], {
      error: (issue) => `doorState ${JSON.stringify(issue.input)}: expected closed, open or null`,
    })
    .nullable(),
});

function checkImportedWall(wall: z.infer<typeof wallFieldsDto>, context: z.RefinementCtx): void {
  const { doorState, ...geometry } = wall;
  const issues = wallShapeDto.safeParse(geometry).error?.issues ?? [];
  for (const { message, path } of issues) context.addIssue({ code: 'custom', message, path });
  if (wall.kind === 'door' && wall.shape !== 'line') {
    context.addIssue({ code: 'custom', message: `door must be a line; got ${wall.shape}` });
  }
  if ((wall.kind === 'door') === (doorState !== null)) return;
  const expected = wall.kind === 'door' ? 'closed or open' : 'null';
  context.addIssue({
    code: 'custom',
    message: `${wall.kind} has doorState ${doorState}; expected ${expected}`,
  });
}

/** A wall of the file and of the import: the geometry of `wallShapeDto` plus the door's state.
 *
 *  Example: `importedWallDto.parse({ kind: 'door', shape: 'line', x: 1, y: 1, width: 1, height: 0, points: [[0, 0], [1, 0]], doorState: 'open' })` */
export const importedWallDto = wallFieldsDto.superRefine(checkImportedWall);
export type ImportedWallDto = z.infer<typeof importedWallDto>;

function checkSegments(walls: readonly ImportedWallDto[], context: z.RefinementCtx): void {
  const total = walls.reduce((sum, wall) => sum + Math.max(wall.points.length - 1, 0), 0);
  if (total <= WALL_SEGMENTS_PER_SCENE_MAX) return;
  context.addIssue({
    code: 'custom',
    message: `${total} wall segments; expected at most ${WALL_SEGMENTS_PER_SCENE_MAX}`,
  });
}

function atMost<Item extends z.ZodType>(item: Item, max: number, field: string) {
  return z.array(item).max(max, {
    error: (issue) => `${(issue.input as unknown[]).length} ${field}; expected at most ${max}`,
  });
}

export const importedWallsDto = atMost(importedWallDto, WALLS_PER_SCENE_MAX, 'walls').superRefine(
  checkSegments,
);

export const importedLightDto = z.strictObject({
  x: lightPlacementDto.shape.x,
  y: lightPlacementDto.shape.y,
  bright: lightPlacementDto.shape.bright,
  dim: lightPlacementDto.shape.dim,
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/, {
      error: (issue) => `color ${String(issue.input)}: expected lowercase #rrggbb`,
    })
    .pipe(z.templateLiteral(['#', z.string()])),
});
export type ImportedLightDto = z.infer<typeof importedLightDto>;

export const importedLightsDto = atMost(importedLightDto, LIGHTS_PER_SCENE_MAX, 'lights');

/** What a token of the map is, in the file and in the import alike; `col`/`row` are its top-left
 *  cell. */
export const importedTokenShape = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(TOKEN_NAME_MAX_LENGTH, {
      error: (issue) =>
        `token name has ${String(issue.input).length} characters; expected 1 to ${TOKEN_NAME_MAX_LENGTH}`,
    }),
  col: integerDto('col', 0, SCENE_CELLS_MAX - 1),
  row: integerDto('row', 0, SCENE_CELLS_MAX - 1),
  width: tokenSideLengthDto,
  height: tokenSideLengthDto,
};

/** The tokens of a map, `[]` when a file or a request from before them has none.
 *
 *  Example: `importedTokenListDto(z.strictObject(importedTokenShape)).parse(undefined) // []` */
export function importedTokenListDto<Item extends z.ZodType>(item: Item) {
  return atMost(item, TOKENS_PER_SCENE_MAX, 'tokens').default([]);
}

const fileTokenDto = z.strictObject({
  ...importedTokenShape,
  image: integerDto('image', 0, LORKARIUM_MAP_TOKEN_IMAGES_MAX - 1),
});

function decodedBytesOf(base64: string): number {
  const padding = base64.length - base64.replace(/=+$/, '').length;
  return (base64.length / 4) * 3 - padding;
}

const tokenImageDto = z.strictObject({
  type: z.literal('image/webp', {
    error: (issue) => `token image type ${JSON.stringify(issue.input)}: expected image/webp`,
  }),
  data: z.base64().superRefine((data, context) => {
    const bytes = decodedBytesOf(data);
    if (bytes <= LORKARIUM_MAP_TOKEN_IMAGE_MAX_BYTES) return;
    context.addIssue({
      code: 'custom',
      message: `token image has ${bytes} bytes; expected at most ${LORKARIUM_MAP_TOKEN_IMAGE_MAX_BYTES}`,
    });
  }),
});

type TokenPlacement = Readonly<{
  grid: ImportedGridDto;
  tokenImages: readonly unknown[];
  tokens: readonly z.infer<typeof fileTokenDto>[];
}>;

function checkTokens(file: TokenPlacement, context: z.RefinementCtx): void {
  const { widthCells, heightCells } = file.grid;
  const images = file.tokenImages.length;
  file.tokens.forEach(({ image, col, row, width, height }, index) => {
    const refuse = (message: string) =>
      context.addIssue({ code: 'custom', message, path: ['tokens', index] });
    if (image >= images) refuse(`image ${image} is out of range; the file has ${images} images`);
    if (col + width <= widthCells && row + height <= heightCells) return;
    refuse(
      `token ${width}×${height} at (${col}, ${row}) is outside the ${widthCells}×${heightCells} grid`,
    );
  });
}

const mapNameDto = z
  .string()
  .min(1)
  .max(LORKARIUM_MAP_NAME_MAX_LENGTH, {
    error: (issue) =>
      `name has ${String(issue.input).length} characters; expected 1 to ${LORKARIUM_MAP_NAME_MAX_LENGTH}`,
  });

const mapBackgroundDto = z.strictObject({
  type: z.literal('image/webp', {
    error: (issue) => `background type ${JSON.stringify(issue.input)}: expected image/webp`,
  }),
  data: z.base64().max(BACKGROUND_MAX_CHARACTERS, {
    error: (issue) =>
      `background has ${String(issue.input).length} base64 characters; expected at most ${BACKGROUND_MAX_CHARACTERS}`,
  }),
});

/** Read before the strict body: whose file it is and how new.
 *
 *  Example: `lorkariumMapFileHeaderDto.safeParse(json).success` */
export const lorkariumMapFileHeaderDto = z.object({
  format: z.literal(LORKARIUM_MAP_FORMAT),
  formatVersion: z.number().int().positive(),
});

/** A whole `.lkmap` file; an unknown field is refused.
 *
 *  Example: `lorkariumMapFileDto.parse(JSON.parse(text)).grid.widthCells` */
export const lorkariumMapFileDto = z
  .strictObject({
    format: z.literal(LORKARIUM_MAP_FORMAT),
    formatVersion: z.literal(LORKARIUM_MAP_FORMAT_VERSION, {
      error: (issue) =>
        `formatVersion ${JSON.stringify(issue.input)}: expected ${LORKARIUM_MAP_FORMAT_VERSION}`,
    }),
    name: mapNameDto,
    grid: importedGridDto,
    vision: importedVisionDto,
    background: mapBackgroundDto,
    walls: importedWallsDto,
    lights: importedLightsDto,
    tokenImages: atMost(tokenImageDto, LORKARIUM_MAP_TOKEN_IMAGES_MAX, 'token images').default([]),
    tokens: importedTokenListDto(fileTokenDto),
  })
  .superRefine(checkTokens);
export type LorkariumMapFileDto = z.infer<typeof lorkariumMapFileDto>;
