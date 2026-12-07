import {
  CUSTOM_DIE_SYMBOL_COUNT_MAX,
  createCustomDieRequestDto,
  type CreateCustomDieRequestDto,
  type CustomDieDto,
  type CustomDieFaceDto,
  type CustomDieOptionDto,
  type CustomDieShapeDto,
  type CustomDieSymbolDto,
} from '@lorkarium/contracts';
import { customDieFaceCountOf, requireCustomDie } from '@lorkarium/game-core';

/** A die as the editor holds it while written: the request's fields, untrimmed. */
export type DieDraft = Readonly<{
  name: string;
  code: string;
  shape: CustomDieShapeDto;
  faces: readonly CustomDieFaceDto[];
}>;

const BLANK_FACE: CustomDieFaceDto = { label: '', imageAssetId: null, options: [] };
const EMPTY_OPTION: CustomDieOptionDto = { symbols: [], value: null };

/** The draft of "Novo dado": a nameless d6 of blank faces.
 *
 *  Example: `newDieDraft().faces.length // 6` */
export function newDieDraft(): DieDraft {
  return withShape({ name: '', code: '', shape: 'd6', faces: [] }, 'd6');
}

/** The draft of a die of the list, to edit.
 *
 *  Example: `dieDraftOf(fate).code // 'F'` */
export function dieDraftOf({ name, code, shape, faces }: CustomDieDto): DieDraft {
  return { name, code, shape, faces };
}

/** The die on another shape: the faces written stay, the rest is blank or dropped.
 *
 *  Example: `withShape(newDieDraft(), 'd8').faces.length // 8` */
export function withShape(draft: DieDraft, shape: CustomDieShapeDto): DieDraft {
  const count = customDieFaceCountOf(shape);
  const kept = draft.faces.slice(0, count);
  const blanks = Array.from({ length: count - kept.length }, () => BLANK_FACE);
  return { ...draft, shape, faces: [...kept, ...blanks] };
}

/** Option `index` of a face; one it does not have yet reads as empty.
 *
 *  Example: `optionOf(blankFace, 0) // { symbols: [], value: null }` */
export function optionOf(face: CustomDieFaceDto, index: number): CustomDieOptionDto {
  return face.options[index] ?? EMPTY_OPTION;
}

/** The face with option `index` replaced (created, on a blank face).
 *
 *  Example: `withOption(face, 0, { symbols: [], value: 1 })` */
export function withOption(
  face: CustomDieFaceDto,
  index: number,
  option: CustomDieOptionDto,
): CustomDieFaceDto {
  const options = [...face.options];
  while (options.length < index) options.push(EMPTY_OPTION);
  options[index] = option;
  return { ...face, options };
}

/** The option with the symbol added once (count 1), or taken off when it was there.
 *
 *  Example: `toggledSymbol({ symbols: [], value: null }, sucessoId).symbols // [{ symbolId: sucessoId, count: 1 }]` */
export function toggledSymbol(option: CustomDieOptionDto, symbolId: string): CustomDieOptionDto {
  const given = option.symbols.some((entry) => entry.symbolId === symbolId);
  const symbols = given
    ? option.symbols.filter((entry) => entry.symbolId !== symbolId)
    : [...option.symbols, { symbolId, count: 1 }];
  return { ...option, symbols };
}

/** The option with the count of one symbol set, kept in 1..9.
 *
 *  Example: `withCount(option, sucessoId, 12)` gives Sucesso 9 */
export function withCount(
  option: CustomDieOptionDto,
  symbolId: string,
  count: number,
): CustomDieOptionDto {
  const kept = Math.min(CUSTOM_DIE_SYMBOL_COUNT_MAX, Math.max(1, count));
  const symbols = option.symbols.map((entry) =>
    entry.symbolId === symbolId ? { ...entry, count: kept } : entry,
  );
  return { ...option, symbols };
}

/** The face made mixed (a second, empty option to fill) or simple again (the second dropped).
 *
 *  Example: `withMixed(face, true).options.length // 2` */
export function withMixed(face: CustomDieFaceDto, mixed: boolean): CustomDieFaceDto {
  if (!mixed) return { ...face, options: face.options.slice(0, 1) };
  return { ...face, options: [optionOf(face, 0), optionOf(face, 1)] };
}

/** The field a die cannot be sent for, with the pt-BR sentence that says why (the value typed and
 *  the shape expected). */
export type DieProblem = Readonly<{ field: 'name' | 'code' | 'faces'; message: string }>;

export type SentDie =
  | Readonly<{ ok: true; die: CreateCustomDieRequestDto }>
  | Readonly<{ ok: false; problem: DieProblem }>;

const CODE_EXAMPLES = 'como L4, F, Lk8';
const CODE_MAX_LENGTH = 8;

/** What goes to the server: the name trimmed, a lone empty option as a blank face; or, while the
 *  die does not hold, the first problem by field (name, code, faces), never a silent refusal.
 *  The game-core's rule is the last check.
 *
 *  Example: `sentDieOf({ ...draft, code: '4L' }, symbols) // { ok: false, problem: { field: 'code', … } }` */
export function sentDieOf(draft: DieDraft, symbols: readonly CustomDieSymbolDto[]): SentDie {
  const die = { ...draft, name: draft.name.trim(), faces: draft.faces.map(withoutEmptyOption) };
  const problem =
    nameProblemOf(die.name) ??
    codeProblemOf(die.code) ??
    facesProblemOf(die.faces, symbols) ??
    ruleProblemOf(die, symbols);
  return problem ? { ok: false, problem } : { ok: true, die };
}

function nameProblemOf(name: string): DieProblem | null {
  return name === '' ? { field: 'name', message: 'Informe o nome do dado.' } : null;
}

function codeProblemOf(code: string): DieProblem | null {
  const refused = (message: string): DieProblem => ({ field: 'code', message });
  if (code === '') {
    return refused(`Informe o código: uma letra e até 7 letras ou números, ${CODE_EXAMPLES}.`);
  }
  if (!/^[A-Za-z]/.test(code)) {
    return refused(`"${code}" não serve: o código começa por uma letra (A a Z), ${CODE_EXAMPLES}.`);
  }
  if (!/^[A-Za-z0-9]+$/.test(code)) {
    return refused(
      `"${code}" não serve: depois da primeira letra, só letras e números (sem espaço, acento ou sinal), ${CODE_EXAMPLES}.`,
    );
  }
  if (code.length <= CODE_MAX_LENGTH) return null;
  return refused(`"${code}" tem ${code.length} caracteres: o código vai até ${CODE_MAX_LENGTH}.`);
}

function facesProblemOf(
  faces: readonly CustomDieFaceDto[],
  symbols: readonly CustomDieSymbolDto[],
): DieProblem | null {
  const known = new Set(symbols.map((symbol) => symbol.id));
  const lost = faces.findIndex((face) =>
    face.options.some((option) => option.symbols.some((entry) => !known.has(entry.symbolId))),
  );
  if (lost < 0) return null;
  return {
    field: 'faces',
    message: `A face ${lost + 1} dá um símbolo que a mesa não tem mais: tire-o dessa face.`,
  };
}

// What the checks above do not name (a face count out of the shape, a label too long) still
// says something instead of a button off with no reason.
function ruleProblemOf(
  die: CreateCustomDieRequestDto,
  symbols: readonly CustomDieSymbolDto[],
): DieProblem | null {
  const refused: DieProblem = { field: 'faces', message: 'O dado não fecha: confira as faces.' };
  if (!createCustomDieRequestDto.safeParse(die).success) return refused;
  try {
    requireCustomDie(die, symbols);
    return null;
  } catch {
    return refused;
  }
}

function withoutEmptyOption(face: CustomDieFaceDto): CustomDieFaceDto {
  const [only, second] = face.options;
  if (second !== undefined || only === undefined) return face;
  const empty = only.symbols.length === 0 && only.value === null;
  return empty ? { ...face, options: [] } : face;
}
