import { useId } from 'react';
import { cn } from '@/lib/utils';

export type TrayDieTileProps = Readonly<{
  /** How the die is named in "Adicionar X" and "Tirar um X". */
  name: string;
  count: number;
  onAdd: () => void;
  onRemove: () => void;
  /** The die's picture and its `dN` under it. */
  children: React.ReactNode;
}>;

/** One tile of the tray's die grids (plain and the table's): a click adds one, the gold count in
 *  the corner says how many the tray holds and the "−" under it takes one off.
 *
 *  Example: `<TrayDieTile name="d20" count={2} onAdd={add} onRemove={remove}><DieGlyph sides={20} /></TrayDieTile>` */
export function TrayDieTile({
  name,
  count,
  onAdd,
  onRemove,
  children,
}: TrayDieTileProps): React.JSX.Element {
  const id = useId();
  const inTray = count > 0;
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Adicionar ${name}`}
        aria-describedby={inTray ? `${id}-count` : undefined}
        data-in-tray={inTray ? 'true' : undefined}
        onClick={onAdd}
        className={cn(
          'flex h-16 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-md border border-input bg-card text-muted-foreground outline-offset-2 transition-colors hover:border-primary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
          inTray && 'border-primary bg-primary/8 text-primary hover:text-primary',
        )}
      >
        {children}
      </button>
      {inTray && <TileCount id={`${id}-count`} name={name} count={count} onRemove={onRemove} />}
    </div>
  );
}

type TileCountProps = Readonly<{ id: string; name: string; count: number; onRemove: () => void }>;

function TileCount({ id, name, count, onRemove }: TileCountProps): React.JSX.Element {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1.5 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-sm bg-primary px-1 text-[11px] font-bold text-primary-foreground tabular-nums"
      >
        {count}
      </span>
      <span id={id} className="sr-only">
        {count} na bandeja
      </span>
      <button
        type="button"
        aria-label={`Tirar um ${name}`}
        onClick={onRemove}
        className="absolute -right-1 -bottom-1.5 flex size-6 items-center justify-center rounded-sm border border-input bg-muted text-sm text-muted-foreground outline-offset-2 transition-colors hover:border-destructive hover:text-destructive-text focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
      >
        −
      </button>
    </>
  );
}
