import {
  symbolPartnersOf,
  type CustomDieFace,
  type CustomDieOption,
  type CustomDieSymbol,
} from './custom-die';

/** One rolled custom die: the face that came up. */
export interface RolledCustomDie {
  readonly face: CustomDieFace;
}

/** The option picked for a mixed face, or `null` for a face with nothing to pick (or not yet). */
export type CustomDiePick = 0 | 1 | null;

/** `closed`: the choice window ended (expired), so unpicked mixed faces count nothing. */
export type CustomDieRollStatus = 'open' | 'closed';

/** Counts by symbol id, in the order of the table list, zeros left out. */
export type SymbolCounts = Readonly<Record<string, number>>;

export interface CustomDieTally {
  readonly raw: SymbolCounts;
  readonly net: SymbolCounts;
  readonly value: number;
  readonly pending: number;
}

/**
 * Tallies a pile of rolled custom dice: raw and net symbol counts (pairs cancel 1 for 1), the sum
 * of the values and how many mixed faces still wait for a pick.
 *
 * Example: customDieTallyOf([{ face }], symbols, [null]) // { raw: { p: 2 }, net: { p: 2 }, value: 0, pending: 0 }
 */
export function customDieTallyOf(
  rolled: readonly RolledCustomDie[],
  symbols: readonly CustomDieSymbol[],
  picks: readonly CustomDiePick[],
  status: CustomDieRollStatus = 'open',
): CustomDieTally {
  requirePickCount(rolled, picks);
  const counted = rolled.map((die, index) =>
    countedOptionOf(die.face, picks[index] ?? null, index),
  );
  const options = counted.filter((option): option is CustomDieOption => option !== null);
  const pending = status === 'open' ? counted.filter((option) => option === null).length : 0;
  const totals = symbolTotalsOf(options, symbols);
  return {
    raw: orderedCounts(totals, symbols),
    net: orderedCounts(netTotalsOf(totals, symbols), symbols),
    value: options.reduce((sum, option) => sum + (option.value ?? 0), 0),
    pending,
  };
}

function requirePickCount(
  rolled: readonly RolledCustomDie[],
  picks: readonly CustomDiePick[],
): void {
  if (picks.length === rolled.length) return;
  throw new RangeError(
    `Custom die picks have ${picks.length} entries: expected ${rolled.length}, one per rolled die.`,
  );
}

const BLANK_OPTION: CustomDieOption = Object.freeze({ symbols: [], value: null });

/** The option that counts for one die; `null` = a mixed face still without a pick. */
function countedOptionOf(
  face: CustomDieFace,
  pick: CustomDiePick,
  index: number,
): CustomDieOption | null {
  const isMixed = face.options.length === 2;
  if (pick !== null && !isMixed) {
    const noun = face.options.length === 1 ? 'option' : 'options';
    throw new RangeError(
      `Pick ${pick} for die ${index} is invalid: its face has ${face.options.length} ${noun}, expected null.`,
    );
  }
  if (isMixed) return pick === null ? null : (face.options[pick] ?? null);
  return face.options[0] ?? BLANK_OPTION;
}

function symbolTotalsOf(
  options: readonly CustomDieOption[],
  symbols: readonly CustomDieSymbol[],
): Map<string, number> {
  const known = symbols.map((symbol) => symbol.id);
  const totals = new Map<string, number>();
  for (const { symbolId, count } of options.flatMap((option) => option.symbols)) {
    if (!known.includes(symbolId)) {
      throw new RangeError(
        `Custom die tally met unknown symbol '${symbolId}': expected one of ${known.join(', ')}.`,
      );
    }
    totals.set(symbolId, (totals.get(symbolId) ?? 0) + count);
  }
  return totals;
}

function netTotalsOf(
  totals: ReadonlyMap<string, number>,
  symbols: readonly CustomDieSymbol[],
): Map<string, number> {
  const partners = symbolPartnersOf(symbols);
  const net = new Map<string, number>();
  for (const [id, count] of totals) {
    const partner = partners.get(id);
    const cancelled = partner === undefined ? 0 : Math.min(count, totals.get(partner) ?? 0);
    net.set(id, count - cancelled);
  }
  return net;
}

function orderedCounts(
  totals: ReadonlyMap<string, number>,
  symbols: readonly CustomDieSymbol[],
): SymbolCounts {
  const counts: Record<string, number> = {};
  for (const { id } of symbols) {
    const count = totals.get(id) ?? 0;
    if (count > 0) counts[id] = count;
  }
  return counts;
}
