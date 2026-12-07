import { dieShapeOf } from './dice-shapes';

/** The physical shapes a custom die can wear: the skin changes, the physics does not. */
export const CUSTOM_DIE_SHAPES = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;

export type CustomDieShape = (typeof CUSTOM_DIE_SHAPES)[number];

/** The numbers the contracts repeat; `symbolsMax` and `diceMax` are the per-table ceilings. */
export const CUSTOM_DIE_LIMITS = Object.freeze({
  codeMaxLength: 8,
  labelMaxLength: 3,
  countMax: 9,
  valueMin: -99,
  valueMax: 99,
  symbolsMax: 30,
  diceMax: 50,
});

const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9]{0,7}$/;

/** A table symbol; `cancels` names the one it cancels 1 for 1 (the pair works both ways). */
export interface CustomDieSymbol {
  readonly id: string;
  readonly name: string;
  readonly cancels: string | null;
}

export interface CustomDieSymbolCount {
  readonly symbolId: string;
  readonly count: number;
}

export interface CustomDieOption {
  readonly symbols: readonly CustomDieSymbolCount[];
  readonly value: number | null;
}

/** 0 options = blank, 1 = simple, 2 = mixed (whoever rolled picks one after the roll). */
export interface CustomDieFace {
  readonly label: string;
  readonly options: readonly CustomDieOption[];
}

export interface CustomDieDefinition {
  readonly code: string;
  readonly shape: CustomDieShape;
  readonly faces: readonly CustomDieFace[];
}

/**
 * The number of faces a custom die needs on a shape, read from the modeled polyhedron.
 *
 * Example: customDieFaceCountOf('d8') // 8
 */
export function customDieFaceCountOf(shape: CustomDieShape): number {
  if (!(CUSTOM_DIE_SHAPES as readonly string[]).includes(shape)) {
    throw new RangeError(
      `Custom die shape '${shape}' is invalid: expected one of ${CUSTOM_DIE_SHAPES.join(', ')}.`,
    );
  }
  return dieShapeOf(shape).faces.length;
}

/**
 * Returns the die as it is when the code, the face count and every face hold; else a RangeError
 * citing the offending value.
 *
 * Example: requireCustomDie({ code: 'F', shape: 'd6', faces }, symbols)
 */
export function requireCustomDie(
  die: CustomDieDefinition,
  symbols: readonly CustomDieSymbol[],
): CustomDieDefinition {
  requireCode(die.code);
  const expected = customDieFaceCountOf(die.shape);
  if (die.faces.length !== expected) {
    throw new RangeError(
      `Custom die ${die.code} has ${die.faces.length} faces: expected ${expected} for ${die.shape}.`,
    );
  }
  const known = new Set(symbols.map((symbol) => symbol.id));
  die.faces.forEach((face, index) =>
    requireFace(face, `Custom die ${die.code} face ${index}`, known),
  );
  return die;
}

function requireCode(code: string): void {
  if (CODE_PATTERN.test(code)) return;
  throw new RangeError(
    `Custom die code '${code}' is invalid: expected a letter then up to 7 letters or digits.`,
  );
}

function requireFace(face: CustomDieFace, where: string, known: ReadonlySet<string>): void {
  if ([...face.label].length > CUSTOM_DIE_LIMITS.labelMaxLength) {
    throw new RangeError(
      `${where} label '${face.label}' is invalid: expected 0 to ${CUSTOM_DIE_LIMITS.labelMaxLength} characters.`,
    );
  }
  if (face.options.length > 2) {
    throw new RangeError(`${where} has ${face.options.length} options: expected 0 to 2.`);
  }
  face.options.forEach((option) => requireOption(option, where, known));
}

function requireOption(option: CustomDieOption, where: string, known: ReadonlySet<string>): void {
  option.symbols.forEach((entry) => requireSymbolCount(entry, where, known));
  const { valueMin, valueMax } = CUSTOM_DIE_LIMITS;
  if (option.value === null || isWholeIn(option.value, valueMin, valueMax)) return;
  throw new RangeError(
    `${where} value ${option.value} is invalid: expected a whole number from ${valueMin} to ${valueMax}.`,
  );
}

function requireSymbolCount(
  entry: CustomDieSymbolCount,
  where: string,
  known: ReadonlySet<string>,
): void {
  if (!known.has(entry.symbolId)) {
    throw new RangeError(
      `${where} uses unknown symbol '${entry.symbolId}': expected one of ${[...known].join(', ')}.`,
    );
  }
  if (isWholeIn(entry.count, 1, CUSTOM_DIE_LIMITS.countMax)) return;
  throw new RangeError(
    `${where} symbol '${entry.symbolId}' count ${entry.count} is invalid: expected a whole number from 1 to ${CUSTOM_DIE_LIMITS.countMax}.`,
  );
}

function isWholeIn(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Returns the table symbols as they are when every pair points to another known symbol and no
 * symbol sits in two pairs; a pair declared on one side only counts for both.
 *
 * Example: requireSymbolPairs([{ id: 's', name: 'Sucesso', cancels: 'f' }, { id: 'f', name: 'Falha', cancels: null }])
 */
export function requireSymbolPairs(
  symbols: readonly CustomDieSymbol[],
): readonly CustomDieSymbol[] {
  const ids = symbols.map((symbol) => symbol.id);
  symbols.forEach((symbol) => requirePairTarget(symbol, ids));
  symbolPartnersOf(symbols);
  return symbols;
}

function requirePairTarget(symbol: CustomDieSymbol, ids: readonly string[]): void {
  if (symbol.cancels === null) return;
  if (symbol.cancels === symbol.id) {
    throw new RangeError(`Symbol '${symbol.id}' cancels itself: expected another symbol or none.`);
  }
  if (ids.includes(symbol.cancels)) return;
  throw new RangeError(
    `Symbol '${symbol.id}' cancels unknown symbol '${symbol.cancels}': expected one of ${ids.join(', ')}.`,
  );
}

/**
 * The partner of each paired symbol, both ways; a symbol in two pairs is a RangeError.
 *
 * Example: symbolPartnersOf(symbols).get('s') // 'f'
 */
export function symbolPartnersOf(symbols: readonly CustomDieSymbol[]): ReadonlyMap<string, string> {
  const partners = new Map<string, string>();
  for (const symbol of symbols) {
    if (symbol.cancels === null) continue;
    linkPartner(partners, symbol.id, symbol.cancels);
    linkPartner(partners, symbol.cancels, symbol.id);
  }
  return partners;
}

function linkPartner(partners: Map<string, string>, id: string, partner: string): void {
  const current = partners.get(id);
  if (current === undefined || current === partner) {
    partners.set(id, partner);
    return;
  }
  const [first, second] = [current, partner].sort();
  throw new RangeError(
    `Symbol '${id}' is paired with '${first}' and '${second}': expected at most one pair per symbol.`,
  );
}
