import {
  sceneGridDto,
  type SceneDto,
  type SceneGridDto,
  type SceneVisionDto,
} from '@lorkarium/contracts';
import {
  heightForWidth,
  widthForHeight,
  type ImageSize,
  type SceneCells,
} from '@/lib/scene-proportion';

/** The "Configurar cena" grid fields as typed: text, so "1,5" and an empty field are possible. */
export type GridForm = Readonly<{
  widthCells: string;
  heightCells: string;
  cellDistance: string;
  cellUnit: string;
  gridVisible: boolean;
  gridOpacity: string;
  freeMovement: boolean;
  rememberExplored: boolean;
}>;

export type GridFormField = Exclude<
  keyof GridForm,
  'gridVisible' | 'freeMovement' | 'rememberExplored'
>;

export type GridFormErrors = Partial<Record<GridFormField, string>>;

export type GridFormResult =
  | Readonly<{ ok: true; grid: SceneGridDto; freeMovement: boolean; rememberExplored: boolean }>
  | Readonly<{ ok: false; errors: GridFormErrors }>;

const FIELD_ERROR: Readonly<Record<GridFormField, string>> = {
  widthCells: 'Use de 1 a 100 casas.',
  heightCells: 'Use de 1 a 100 casas.',
  cellDistance: 'Use uma distância maior que zero, como 1,5.',
  cellUnit: 'Escolha cm, m ou km.',
  gridOpacity: 'Use de 0 a 100.',
};

/** The tabs of "Configurar cena", in their order: "Fundo e tamanho", "Grid", "Visão". */
export type SceneTab = 'size' | 'grid' | 'vision';

export const SCENE_TABS: readonly SceneTab[] = ['size', 'grid', 'vision'];

const TAB_OF_FIELD: Readonly<Record<GridFormField, SceneTab>> = {
  widthCells: 'size',
  heightCells: 'size',
  cellDistance: 'grid',
  cellUnit: 'grid',
  gridOpacity: 'grid',
};

/** Whether this tab has a field to fix, for the mark on its label.
 *
 *  Example: `tabHasErrors(errors, 'grid') // true with errors.cellDistance` */
export function tabHasErrors(errors: GridFormErrors, tab: SceneTab): boolean {
  return Object.keys(errors).some((field) => isGridFormField(field) && TAB_OF_FIELD[field] === tab);
}

/** The first tab, in the order of the tabs, with a field to fix; `null` when there is none.
 *
 *  Example: `sceneTabOfErrors({ gridOpacity: '…', heightCells: '…' }) // 'size'` */
export function sceneTabOfErrors(errors: GridFormErrors): SceneTab | null {
  return SCENE_TABS.find((tab) => tabHasErrors(errors, tab)) ?? null;
}

/** "Visão dos tokens": off (everything shows), dark (each token's sight), daylight (no limit,
 *  walls still cut). */
export const VISION_OPTIONS: ReadonlyArray<Readonly<{ value: SceneVisionDto; label: string }>> = [
  { value: 'off', label: 'Desligada' },
  { value: 'dark', label: 'Escuro' },
  { value: 'daylight', label: 'Luz do dia' },
];

export const VISION_HINT =
  'Escuro: cada token vê até o seu alcance. Luz do dia: só as paredes escondem.';

export const FREE_MOVEMENT_HINT = 'Os tokens ficam onde forem soltos, sem encaixar nas casas.';

export const REMEMBER_EXPLORED_HINT = 'O que cada jogador já viu fica escurecido em vez de preto.';

/** With the vision off there is no dark to remember: the setting waits for the vision. */
export const REMEMBER_EXPLORED_OFF_HINT = 'Ligue a visão dos tokens para lembrar o que foi visto.';

/** The units offered in "Unidade". */
export const CELL_UNITS: readonly string[] = ['cm', 'm', 'km'];

/** The units to offer: cm, m and km, plus the scene's own when it is another one (a scene saved
 *  before the list existed keeps its unit until the master picks one).
 *
 *  Example: `unitOptionsOf('ft') // ['cm', 'm', 'km', 'ft']` */
export function unitOptionsOf(current: string): readonly string[] {
  return CELL_UNITS.includes(current) || current === '' ? CELL_UNITS : [...CELL_UNITS, current];
}

const DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false });

/** The form filled with the scene as it is now.
 *
 *  Example: `useState(() => gridFormOf(scene))` */
export function gridFormOf(scene: SceneDto): GridForm {
  return {
    widthCells: String(scene.widthCells),
    heightCells: String(scene.heightCells),
    cellDistance: DECIMAL.format(scene.cellDistance),
    cellUnit: scene.cellUnit,
    gridVisible: scene.gridVisible,
    gridOpacity: String(scene.gridOpacity),
    freeMovement: scene.freeMovement,
    rememberExplored: scene.rememberExplored,
  };
}

/** The form → the grid to send, validated by the same DTO as the server, or one message per field.
 *
 *  Example: `const result = parseGridForm(form); if (result.ok) await commands.configureScene(id, result.grid)` */
export function parseGridForm(form: GridForm): GridFormResult {
  const parsed = sceneGridDto.safeParse({
    widthCells: numberOf(form.widthCells),
    heightCells: numberOf(form.heightCells),
    cellDistance: numberOf(form.cellDistance),
    cellUnit: form.cellUnit,
    gridVisible: form.gridVisible,
    gridOpacity: numberOf(form.gridOpacity),
  });
  if (parsed.success) {
    const { freeMovement, rememberExplored } = form;
    return { ok: true, grid: parsed.data, freeMovement, rememberExplored };
  }
  const errors: GridFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (isGridFormField(field)) errors[field] = FIELD_ERROR[field];
  }
  return { ok: false, errors };
}

/** The form with these cells in the width and height fields.
 *
 *  Example: `withCells(form, cellsForImage(image, 20))` */
export function withCells(form: GridForm, cells: SceneCells): GridForm {
  return { ...form, widthCells: String(cells.widthCells), heightCells: String(cells.heightCells) };
}

/** With the lock on: the field just typed (width or height) drives the other by the image's
 *  proportion; a field that is not a whole number yet leaves the other alone.
 *
 *  Example: `keepProportion(before, after, { width: 1400, height: 700 })` */
export function keepProportion(before: GridForm, after: GridForm, image: ImageSize): GridForm {
  if (after.widthCells !== before.widthCells) {
    const width = wholeOf(after.widthCells);
    return width ? { ...after, heightCells: String(heightForWidth(image, width)) } : after;
  }
  if (after.heightCells === before.heightCells) return after;
  const height = wholeOf(after.heightCells);
  return height ? { ...after, widthCells: String(widthForHeight(image, height)) } : after;
}

/** A positive whole number typed in a cells field, or `null`.
 *
 *  Example: `wholeOf('20') // 20` */
export function wholeOf(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value > 0 ? value : null;
}

// pt-BR decimal comma; an empty field is no number at all, never 0.
function numberOf(text: string): number {
  const trimmed = text.trim().replace(',', '.');
  return trimmed === '' ? Number.NaN : Number(trimmed);
}

function isGridFormField(key: unknown): key is GridFormField {
  return typeof key === 'string' && key in FIELD_ERROR;
}
