import type {
  CustomDiceCatalogDto,
  CustomDieDto,
  CustomDieSymbolDto,
  PlanLimits,
} from '@lorkarium/contracts';
import { PlusIcon, SearchIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RECONNECTING_TABLE } from '@/features/board/board-messages';
import { countGate, planHintIdOf } from '@/features/plans/plan-gate';
import { PlanGated } from '@/features/plans/plan-gated';
import { PlanGateHint } from '@/features/plans/plan-gate-hint';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import { PLAN_NAMES } from '@/lib/plan-seal';
import { useCustomDice, type CustomDiceStatus } from '@/stores/custom-dice-store';
import { diceMatching, type CustomDiceLink } from './custom-dice-link';
import { DieCardGrid, DieCardSkeleton } from './die-card-grid';
import { DieEditorSheet, type DieChoice } from './die-editor-sheet';
import { SymbolStrip } from './symbol-strip';

const LOAD_FAILED = 'Não deu para carregar os dados da mesa. Confira a conexão.';
const EMPTY_TEXT =
  'A mesa não tem dados personalizados. Crie os símbolos do sistema (como Sucesso e Falha) em “Novo símbolo” e depois o dado em “Novo dado”. Dado só com números, como o Fate, não precisa de símbolo.';
const PAGE_PAD = 'px-4 sm:px-8 lg:px-12';

/** The body of "Dados da mesa" (master), under the page's bar: what the dice are, the plan's
 *  count, the table's symbols, the search and "Novo dado", then the cards; a card (or "Novo dado")
 *  opens the editor in a sheet. It reads the list when it opens and follows `customDice:changed`.
 *  While loading, a skeleton; failed, "Tentar de novo"; offline, the list stays and every command
 *  waits; on a plan without custom dice, which plan has them.
 *
 *  Example: `<RoomCoverPage …><CustomDiceCatalogPage link={link} /></RoomCoverPage>` */
export function CustomDiceCatalogPage({
  link,
}: Readonly<{ link: CustomDiceLink }>): React.JSX.Element {
  const { store } = link;
  useEffect(() => {
    void store.getState().load();
  }, [store]);
  const status = useCustomDice(store, (state) => state.status);
  const catalog = useCustomDice(store, (state) => state.catalog);
  const limits = usePlanLimits().table;
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<DieChoice | null>(null);
  const shown = useMemo(() => diceMatching(catalog.dice, query), [catalog.dice, query]);
  const absent = limits?.maxCustomDice === 0 && catalog.dice.length === 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CatalogHeader
        link={link}
        limits={limits}
        absent={absent}
        catalog={catalog}
        query={query}
        onQuery={setQuery}
        onNew={() => setChoice({ kind: 'new' })}
      />
      <div className={`min-h-0 flex-1 overflow-y-auto py-6 ${PAGE_PAD}`}>
        <CatalogBody
          link={link}
          status={status}
          absent={absent}
          dice={catalog.dice}
          shown={shown}
          symbols={catalog.symbols}
          onOpen={(die) => setChoice({ kind: 'edit', dieId: die.id })}
        />
      </div>
      <DieEditorSheet link={link} catalog={catalog} choice={choice} onChoose={setChoice} />
    </div>
  );
}

type CatalogHeaderProps = Readonly<{
  link: CustomDiceLink;
  limits: PlanLimits | null;
  absent: boolean;
  catalog: CustomDiceCatalogDto;
  query: string;
  onQuery: (query: string) => void;
  onNew: () => void;
}>;

function CatalogHeader(props: CatalogHeaderProps): React.JSX.Element {
  const { link, limits, absent, catalog } = props;
  return (
    <div className={`flex shrink-0 flex-col gap-4 border-b border-divider py-4 ${PAGE_PAD}`}>
      <p className="max-w-prose text-sm text-muted-foreground">
        Dados com faces próprias para o sistema da mesa. Na fórmula, pelo código:{' '}
        <code className="font-mono text-foreground">4dF</code>,{' '}
        <code className="font-mono text-foreground">2dL8+1d6</code>.
        <PlanCount limits={limits} count={catalog.dice.length} />
      </p>
      {!link.online && (
        <p role="status" className="text-sm text-destructive-text">
          {RECONNECTING_TABLE}
        </p>
      )}
      {!absent && <SymbolStrip link={link} symbols={catalog.symbols} />}
      <div className="flex flex-wrap items-center gap-2">
        <SearchField query={props.query} onQuery={props.onQuery} />
        <NewDieButton link={link} limits={limits} count={catalog.dice.length} onNew={props.onNew} />
      </div>
    </div>
  );
}

function PlanCount({ limits, count }: Readonly<{ limits: PlanLimits | null; count: number }>) {
  const max = limits?.maxCustomDice ?? null;
  if (max === null || max === 0) return null;
  return <span className="tabular-nums">{` ${count} de ${max} dados do plano.`}</span>;
}

type NewDieButtonProps = Readonly<{
  link: CustomDiceLink;
  limits: PlanLimits | null;
  count: number;
  onNew: () => void;
}>;

function NewDieButton({ link, limits, count, onNew }: NewDieButtonProps): React.JSX.Element {
  const hintId = useId();
  const gate = countGate(limits, 'customDice', count);
  return (
    <div className="ml-auto">
      <PlanGated gate={gate}>
        <Button
          type="button"
          size="sm"
          disabled={!link.online}
          aria-describedby={planHintIdOf(gate, hintId)}
          onClick={gate.open ? onNew : undefined}
        >
          <PlusIcon aria-hidden="true" />
          Novo dado
        </Button>
      </PlanGated>
      <PlanGateHint id={hintId} gate={gate} />
    </div>
  );
}

function SearchField({
  query,
  onQuery,
}: Readonly<{ query: string; onQuery: (query: string) => void }>): React.JSX.Element {
  const id = useId();
  return (
    <div className="relative w-full max-w-xs">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-placeholder"
      />
      <label htmlFor={id} className="sr-only">
        Buscar dado
      </label>
      <Input
        id={id}
        type="search"
        value={query}
        placeholder="Buscar dado"
        onChange={(event) => onQuery(event.target.value)}
        className="h-9 pl-9 text-sm"
      />
    </div>
  );
}

type CatalogBodyProps = Readonly<{
  link: CustomDiceLink;
  status: CustomDiceStatus;
  absent: boolean;
  dice: readonly CustomDieDto[];
  shown: readonly CustomDieDto[];
  symbols: readonly CustomDieSymbolDto[];
  onOpen: (die: CustomDieDto) => void;
}>;

function CatalogBody(props: CatalogBodyProps): React.JSX.Element {
  if (props.status === 'idle' || props.status === 'loading') return <DieCardSkeleton />;
  if (props.status === 'failed') return <LoadFailed link={props.link} />;
  if (props.absent)
    return (
      <BodyText
        text={`Dados personalizados estão disponíveis a partir do plano ${PLAN_NAMES.narrador}.`}
      />
    );
  if (props.dice.length === 0) return <BodyText text={EMPTY_TEXT} />;
  return <DieCardGrid shown={props.shown} symbols={props.symbols} onOpen={props.onOpen} />;
}

function BodyText({ text }: Readonly<{ text: string }>): React.JSX.Element {
  return <p className="max-w-prose text-sm text-muted-foreground">{text}</p>;
}

function LoadFailed({ link }: Readonly<{ link: CustomDiceLink }>): React.JSX.Element {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="text-sm">{LOAD_FAILED}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void link.store.getState().load()}
      >
        Tentar de novo
      </Button>
    </div>
  );
}
