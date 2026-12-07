import type { CustomFaceInput, CustomSymbolInput, DiceColor } from './dice-roll-input';

/** One color of a face and the share of the face it covers. `color` null = the die color of
 *  whoever rolled. `rank` orders the bands the same way on every face and die: the place of the
 *  color's first symbol in the table's list (the die color after all of them).
 *
 *  Example: `{ color: 'gold', fraction: 2 / 3, rank: 0 }` */
export interface ColorBand {
  readonly color: DiceColor | null;
  readonly fraction: number;
  readonly rank: number;
}

interface WeightedColor {
  readonly color: DiceColor | null;
  readonly weight: number;
  readonly rank: number;
}

function symbolRankOf(symbolId: string, symbols: readonly CustomSymbolInput[]): number {
  const rank = symbols.findIndex((each) => each.id === symbolId);
  if (rank >= 0) return rank;
  const known = symbols.map((each) => each.id).join(', ');
  throw new RangeError(
    `Custom die symbol "${symbolId}" is not in the roll's symbols: expected one of ${known}.`,
  );
}

// Same color = one band, ranked by its first symbol in the table; shares sum to 1.
function bandsOf(weighted: readonly WeightedColor[]): ColorBand[] {
  const byColor = new Map<DiceColor | null, WeightedColor>();
  for (const entry of weighted) {
    const known = byColor.get(entry.color);
    const rank = Math.min(entry.rank, known?.rank ?? entry.rank);
    byColor.set(entry.color, { ...entry, rank, weight: entry.weight + (known?.weight ?? 0) });
  }
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  return [...byColor.values()]
    .sort((a, b) => a.rank - b.rank)
    .map(({ color, weight, rank }) => ({ color, fraction: weight / total, rank }));
}

/** The color bands of a whole face: each color weighs the sum of the counts of its symbols,
 *  over both options of a mixed face; a face without symbols is the die color.
 *
 *  Example: `faceColorBandsOf(precisao2Controle1, symbols) // [{ color: 'gold', fraction: 2/3, rank: 0 }, { color: '#2e86de', fraction: 1/3, rank: 1 }]` */
export function faceColorBandsOf(
  face: CustomFaceInput,
  symbols: readonly CustomSymbolInput[],
): ColorBand[] {
  const weighted = face.options.flatMap((option) =>
    option.symbols.map((given) => {
      const rank = symbolRankOf(given.symbolId, symbols);
      return { color: symbols[rank]?.color ?? null, weight: given.count, rank };
    }),
  );
  if (weighted.length === 0) return [{ color: null, fraction: 1, rank: symbols.length }];
  return bandsOf(weighted);
}
