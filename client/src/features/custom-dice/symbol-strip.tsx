import type { CustomDieSymbolDto } from '@lorkarium/contracts';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { memberColorCss } from '@/lib/member-color';
import type { CustomDiceLink } from './custom-dice-link';
import { SymbolDialog } from './symbol-dialog';

type SymbolChoice = Readonly<{ kind: 'new' }> | Readonly<{ kind: 'edit'; symbolId: string }>;

export type SymbolStripProps = Readonly<{
  link: CustomDiceLink;
  symbols: readonly CustomDieSymbolDto[];
}>;

/** "Símbolos" on top of "Dados da mesa": each symbol of the table with its color and the one it
 *  cancels ("anula Falha"), opening its dialog, then "Novo símbolo". Offline, nothing opens.
 *
 *  Example: `<SymbolStrip link={link} symbols={catalog.symbols} />` */
export function SymbolStrip({ link, symbols }: SymbolStripProps): React.JSX.Element {
  const [choice, setChoice] = useState<SymbolChoice | null>(null);
  const editing =
    choice?.kind === 'edit'
      ? (symbols.find((symbol) => symbol.id === choice.symbolId) ?? null)
      : null;
  // A symbol deleted meanwhile (here or by another master) closes its dialog.
  const open = choice?.kind === 'new' || editing !== null;
  return (
    <section aria-label="Símbolos da mesa" className="flex flex-wrap items-center gap-2">
      <span className="text-xs tracking-[0.12em] text-muted-foreground uppercase">Símbolos</span>
      {symbols.map((symbol) => (
        <SymbolTag
          key={symbol.id}
          symbol={symbol}
          symbols={symbols}
          disabled={!link.online}
          onOpen={() => setChoice({ kind: 'edit', symbolId: symbol.id })}
        />
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!link.online}
        onClick={() => setChoice({ kind: 'new' })}
      >
        <PlusIcon aria-hidden="true" />
        Novo símbolo
      </Button>
      {open && (
        <SymbolDialog
          link={link}
          symbols={symbols}
          editing={editing}
          onClose={() => setChoice(null)}
        />
      )}
    </section>
  );
}

type SymbolTagProps = Readonly<{
  symbol: CustomDieSymbolDto;
  symbols: readonly CustomDieSymbolDto[];
  disabled: boolean;
  onOpen: () => void;
}>;

function SymbolTag({ symbol, symbols, disabled, onOpen }: SymbolTagProps): React.JSX.Element {
  const cancels = symbols.find((other) => other.id === symbol.cancels);
  return (
    <button
      type="button"
      aria-label={`Editar o símbolo ${symbol.name}`}
      disabled={disabled}
      onClick={onOpen}
      className="flex h-8 items-center gap-2 rounded-sm border border-border bg-card px-2 text-sm transition-colors hover:border-primary disabled:pointer-events-none disabled:opacity-50"
    >
      <SymbolSwatch symbol={symbol} />
      {symbol.name}
      {cancels && <span className="text-muted-foreground">anula {cancels.name}</span>}
    </button>
  );
}

/** The small square of a symbol's color.
 *
 *  Example: `<SymbolSwatch symbol={sucesso} />` */
export function SymbolSwatch({
  symbol,
}: Readonly<{ symbol: CustomDieSymbolDto }>): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="size-3 shrink-0 rounded-sm"
      style={{ background: memberColorCss(symbol.color) }}
    />
  );
}
