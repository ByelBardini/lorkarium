import type { CustomDieDto, CustomDieSymbolDto } from '@lorkarium/contracts';
import { LockIcon } from 'lucide-react';
import { symbolNamesOf } from './custom-dice-link';
import { FaceChip } from './face-chip';

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-3';

export type DieCardGridProps = Readonly<{
  shown: readonly CustomDieDto[];
  symbols: readonly CustomDieSymbolDto[];
  onOpen: (die: CustomDieDto) => void;
}>;

/** The cards of "Dados da mesa": name, `dCÓDIGO` in gold, the shape, the faces as the die wears
 *  them and the symbols it gives; a die past the plan carries the "Só leitura" lock. A card opens
 *  its editor. With nothing shown, "Nenhum dado com esse nome.".
 *
 *  Example: `<DieCardGrid shown={dice} symbols={symbols} onOpen={(die) => edit(die.id)} />` */
export function DieCardGrid({ shown, symbols, onOpen }: DieCardGridProps): React.JSX.Element {
  if (shown.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhum dado com esse nome.</p>;
  }
  return (
    <div className={GRID}>
      {shown.map((die) => (
        <DieCard key={die.id} die={die} symbols={symbols} onOpen={() => onOpen(die)} />
      ))}
    </div>
  );
}

type DieCardProps = Readonly<{
  die: CustomDieDto;
  symbols: readonly CustomDieSymbolDto[];
  onOpen: () => void;
}>;

function DieCard({ die, symbols, onOpen }: DieCardProps): React.JSX.Element {
  const names = symbolNamesOf(die, symbols);
  return (
    <button
      type="button"
      aria-label={`Editar ${die.name}`}
      onClick={onOpen}
      className="flex flex-col gap-3 rounded-sm border border-border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:border-primary focus-visible:outline-none"
    >
      <div className="flex items-baseline gap-2">
        <span className="truncate font-display text-lg font-semibold">{die.name}</span>
        <code className="font-mono text-sm text-primary">d{die.code}</code>
        <span className="ml-auto shrink-0 text-xs tracking-[0.12em] text-muted-foreground uppercase">
          Forma {die.shape}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        {die.faces.map((face, index) => (
          <FaceChip key={index} face={face} symbols={symbols} size="sm" />
        ))}
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">
          {names.length > 0 ? names.join(' · ') : 'Só valores: soma no total'}
        </span>
        {die.planLocked && <ReadOnlyLock />}
      </p>
    </button>
  );
}

function ReadOnlyLock(): React.JSX.Element {
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs">
      <LockIcon aria-hidden="true" className="size-3.5" />
      Só leitura
    </span>
  );
}

/** The skeleton of the cards while the list is on its way.
 *
 *  Example: `{status === 'loading' && <DieCardSkeleton />}` */
export function DieCardSkeleton(): React.JSX.Element {
  return (
    <div aria-busy="true" aria-label="Carregando os dados…" className={GRID}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex h-32 flex-col gap-3 rounded-sm border border-border bg-card p-4"
        >
          <div className="h-5 w-32 rounded-sm bg-muted" />
          <div className="h-7 w-48 rounded-sm bg-muted" />
          <div className="h-4 w-40 rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  );
}
