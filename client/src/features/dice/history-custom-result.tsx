import type { CustomDieSymbolDto } from '@lorkarium/contracts';
import { FaceChip } from '@/features/custom-dice/face-chip';
import { hiddenDiceText, type CustomPartBreakdown, type SymbolCount } from '@/lib/dice-breakdown';
import { memberColorCss } from '@/lib/member-color';
import { cn } from '@/lib/utils';
import { pendingChoiceText, rawCountText, signedText, valueBreakdownText } from './dice-messages';

export type CustomFacesProps = Readonly<{
  custom: CustomPartBreakdown;
  /** The roll's copy of the table's symbols: the faces' colors and names. */
  symbols: readonly CustomDieSymbolDto[];
}>;

/** The faces that came up, small and colored like the die (mixed on the diagonal, ×2 in the
 *  corner), and how many were left out.
 *
 *  Example: `<CustomFaces custom={part.custom} symbols={event.customSymbols ?? []} />` */
export function CustomFaces({ custom, symbols }: CustomFacesProps): React.JSX.Element {
  return (
    <>
      {custom.faces.map((mark, index) => (
        <FaceChip key={index} face={mark.face} symbols={symbols} size="sm" />
      ))}
      {custom.hiddenFaces > 0 && (
        <span className="text-muted-foreground">{hiddenDiceText(custom.hiddenFaces)}</span>
      )}
    </>
  );
}

export type CustomResultProps = Readonly<{
  custom: CustomPartBreakdown;
  /** The part's total (the faces' values, the plain dice and the numbers). */
  total: number;
  modifier: number | null;
  /** "+ 2 à escolha" while the mixed faces may still be picked. */
  choosing: boolean;
  /** The notice over the board: the count as large as its total. */
  large?: boolean;
}>;

/** The result of a part with the table's dice: the net count by symbol in large serif type with
 *  the raw count beside it when a pair cancelled, the signed total when there is no symbol (or
 *  a value besides them), and the mixed faces still to pick.
 *
 *  Example: `<CustomResult custom={part.custom} total={part.total} modifier={part.modifier} choosing />` */
export function CustomResult(props: CustomResultProps): React.JSX.Element {
  const { custom, total, modifier } = props;
  const numberClass = props.large ? 'text-5xl' : 'text-3xl';
  const showsTotal = custom.results.length === 0 || total !== 0;
  return (
    <p data-testid="roll-total" className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      {custom.results.map((entry) => (
        <SymbolResult key={entry.symbol.id} entry={entry} numberClass={numberClass} />
      ))}
      {showsTotal && <BigNumber className={numberClass}>{signedText(total)}</BigNumber>}
      {showsTotal && modifier !== null && <Aside>{valueBreakdownText(total, modifier)}</Aside>}
      {custom.cancelled && <Aside>{rawCountText(custom.raw)}</Aside>}
      {props.choosing && custom.pending > 0 && <Aside>{pendingChoiceText(custom.pending)}</Aside>}
    </p>
  );
}

type SymbolResultProps = Readonly<{ entry: SymbolCount; numberClass: string }>;

function SymbolResult({ entry, numberClass }: SymbolResultProps): React.JSX.Element {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <SymbolSwatch symbol={entry.symbol} />
      <BigNumber className={numberClass}>{entry.count}</BigNumber>
      <span className="text-sm text-foreground">{entry.symbol.name}</span>
    </span>
  );
}

/** The color of a symbol of the table, beside its name or its count.
 *
 *  Example: `<SymbolSwatch symbol={sucesso} />` */
export function SymbolSwatch({ symbol }: Readonly<{ symbol: CustomDieSymbolDto }>) {
  return (
    <span
      aria-hidden="true"
      className="size-3 shrink-0 self-center rounded-sm"
      style={{ background: memberColorCss(symbol.color) }}
    />
  );
}

type TextProps = Readonly<{ className?: string; children: React.ReactNode }>;

function BigNumber({ className, children }: TextProps): React.JSX.Element {
  return (
    <span className={cn('font-display leading-none font-semibold tabular-nums', className)}>
      {children}
    </span>
  );
}

function Aside({ children }: TextProps): React.JSX.Element {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}
