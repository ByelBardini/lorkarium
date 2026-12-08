import type { CombatantDto, TokenDto } from '@lorkarium/contracts';
import { DicesIcon, LoaderCircleIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { Button } from '@/components/ui/button';
import { initiativeRollFailureMessage } from '@/features/board/board-messages';
import { useTableInitiativeRules } from '@/features/board/table-initiative-rules';
import { entryLabelOf } from '@/lib/combat-entries';
import {
  initiativeModifierKeyOf,
  readInitiativeModifier,
  writeInitiativeModifier,
} from '@/lib/initiative-modifier-memory';
import {
  isInitiativePromptShown,
  pendingInitiativeOf,
  promptEntriesOf,
} from '@/lib/initiative-prompt';
import type { ChoiceStorage } from '@/lib/stored-choice';
import type { BoardCommandResult } from '@/services/board-command-sender';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { useTablePresence, type TablePresenceStore } from '@/stores/table-presence-store';
import { InitiativeModifierField } from './initiative-modifier-field';
import { initiativeModifierProblemOf } from './initiative-modifier-problem';
import { sendForAnswer } from './initiative-roll-command';

/** Where the modifier of each token is remembered: the browser's storage, for this account and
 *  this table. */
export type InitiativePromptMemory = Readonly<{
  storage: ChoiceStorage;
  accountId: string;
  campaignId: string;
}>;

export type InitiativePromptProps = Readonly<{
  table: Readonly<{ board: StoreApi<BoardStore>; presence: StoreApi<TablePresenceStore> }>;
  interaction: StoreApi<BoardInteractionStore>;
  memory: InitiativePromptMemory;
}>;

const NO_TOKENS: readonly TokenDto[] = [];
const OFFLINE_TEXT = 'Sem conexão com a mesa. Reconectando…';

/** "Role sua iniciativa": a card in the middle of the board, with no overlay, while the table has
 *  its players roll and one of the player's entries is blank — born from the state, so it comes
 *  back on F5 and for an entry added later. "Rolar depois" sets it aside until a new blank entry.
 *
 *  Example: `<InitiativePrompt table={{ board, presence }} interaction={interaction} memory={{ storage: window.localStorage, accountId, campaignId }} />` */
export function InitiativePrompt({ table, interaction, memory }: InitiativePromptProps) {
  const prompt = usePromptEntries(table);
  if (!prompt.shown) return null;
  const { formula, offline } = prompt;
  return (
    <PromptCard offline={offline} formula={formula} onLater={prompt.later}>
      {prompt.rows.map((entry) => (
        <PromptRow
          key={entry.id}
          entry={entry}
          name={entryLabelOf(entry, prompt.tokens)}
          rules={{ formula, offline }}
          interaction={interaction}
          memory={memory}
          onRolled={() => prompt.rolled(entry.id)}
        />
      ))}
    </PromptCard>
  );
}

type PromptEntries = Readonly<{
  shown: boolean;
  rows: readonly CombatantDto[];
  tokens: readonly TokenDto[];
  formula: string;
  offline: boolean;
  later: () => void;
  rolled: (entryId: string) => void;
}>;

function usePromptEntries(table: InitiativePromptProps['table']): PromptEntries {
  const { playersRoll, formula } = useTableInitiativeRules();
  const { combat, tokens, isMaster } = usePromptBoard(table.board);
  const offline = useTablePresence(table.presence, (state) => state.status !== 'live');
  const pending = useMemo(
    () => pendingInitiativeOf(combat, tokens, { isMaster, playersRoll }),
    [combat, tokens, isMaster, playersRoll],
  );
  const [laterIds, setLaterIds] = useState<readonly string[]>([]);
  const [rolledIds, setRolledIds] = useState<readonly string[]>([]);
  // Nothing left to roll: the totals shown so far go with the card.
  if (pending.length === 0 && rolledIds.length > 0) setRolledIds([]);
  return {
    shown: isInitiativePromptShown(pending, laterIds),
    rows: promptEntriesOf(combat, pending, rolledIds),
    ...{ tokens, formula, offline },
    later: () => setLaterIds(pending.map(({ id }) => id)),
    rolled: (entryId) => setRolledIds((ids) => [...ids, entryId]),
  };
}

function usePromptBoard(board: StoreApi<BoardStore>) {
  const combat = useBoard(board, (state) => state.board?.combat ?? null);
  const tokens = useBoard(board, (state) => state.board?.tokens ?? NO_TOKENS);
  const isMaster = useBoard(board, (state) => state.board?.viewer.role === 'master');
  return { combat, tokens, isMaster };
}

function memoryKeyOf(memory: InitiativePromptMemory, entry: CombatantDto): string | null {
  const [tokenId] = entry.tokenIds;
  if (!tokenId) return null;
  return initiativeModifierKeyOf({ ...memory, tokenId });
}

type PromptCardProps = Readonly<{
  offline: boolean;
  formula: string;
  onLater: () => void;
  children: React.ReactNode;
}>;

// The board stays usable around it: only the card takes the pointer.
function PromptCard({ offline, formula, onLater, children }: PromptCardProps) {
  const titleId = useId();
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
      <section
        aria-labelledby={titleId}
        className="pointer-events-auto w-full max-w-md animate-in border border-border bg-card p-5 fade-in-0 zoom-in-95 motion-reduce:animate-none"
      >
        <h2 id={titleId} className="font-display text-xl">
          Role sua iniciativa
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          A mesa rola {formula}. Some o seu modificador; pode ter dados, como 5+1d6.
        </p>
        <ul className="mt-4 flex flex-col">{children}</ul>
        <p role="status" className="mt-3 text-xs text-muted-foreground empty:hidden">
          {offline ? OFFLINE_TEXT : ''}
        </p>
        <div className="mt-4 flex justify-end">
          <Button type="button" variant="ghost" onClick={onLater}>
            Rolar depois
          </Button>
        </div>
      </section>
    </div>
  );
}

type PromptRowProps = Readonly<{
  entry: CombatantDto;
  name: string;
  rules: Readonly<{ formula: string; offline: boolean }>;
  interaction: StoreApi<BoardInteractionStore>;
  memory: InitiativePromptMemory;
  onRolled: () => void;
}>;

function PromptRow(props: PromptRowProps) {
  const { entry, name, rules } = props;
  const roll = useRowRoll(props);
  const rolled = entry.initiative !== null;
  return (
    <li className="border-b border-divider py-3 last:border-b-0">
      <form className="flex items-start gap-3" onSubmit={roll.submit}>
        <span className="w-20 truncate pt-2 text-sm font-semibold">{name}</span>
        <div className="min-w-0 flex-1">
          <InitiativeModifierField
            name={name}
            formula={rules.formula}
            value={roll.modifier}
            problem={roll.problem}
            disabled={rolled || roll.rolling}
            onChange={roll.change}
          />
        </div>
        {rolled ? (
          <span className="pt-1 font-display text-2xl text-primary tabular-nums">
            {entry.initiative}
          </span>
        ) : (
          <RollSubmit rolling={roll.rolling} disabled={rules.offline} />
        )}
      </form>
    </li>
  );
}

function RollSubmit({ rolling, disabled }: Readonly<{ rolling: boolean; disabled: boolean }>) {
  return (
    <Button type="submit" disabled={disabled || rolling} aria-busy={rolling}>
      {rolling ? (
        <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
      ) : (
        <DicesIcon aria-hidden="true" />
      )}
      Rolar
    </Button>
  );
}

type RowRoll = Readonly<{
  modifier: string;
  problem: string | null;
  rolling: boolean;
  change: (text: string) => void;
  submit: (event: React.FormEvent<HTMLFormElement>) => void;
}>;

// The row's own roll: the remembered modifier, the check before sending, the refusal on the row.
function useRowRoll(props: PromptRowProps): RowRoll {
  const { entry, rules, memory } = props;
  const [modifier, setModifier] = useState(() => rememberedModifierOf(memory, entry));
  const [problem, setProblem] = useState<string | null>(null);
  const [rolling, setRolling] = useState(false);
  const send = async (): Promise<void> => {
    const refused = initiativeModifierProblemOf(rules.formula, modifier);
    if (refused) return setProblem(refused);
    setRolling(true);
    const refusal = await sendPromptRoll(props, modifier.trim());
    setRolling(false);
    setProblem(refusal);
  };
  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!rolling && !rules.offline && entry.initiative === null) void send();
  };
  const change = (text: string): void => {
    setModifier(text);
    setProblem(null);
  };
  return { modifier, problem, rolling, change, submit };
}

function rememberedModifierOf(memory: InitiativePromptMemory, entry: CombatantDto): string {
  const key = memoryKeyOf(memory, entry);
  return key ? readInitiativeModifier(memory.storage, key) : '';
}

// The modifier is remembered only once the server confirmed the roll.
async function sendPromptRoll(props: PromptRowProps, modifier: string): Promise<string | null> {
  const { entry, name, interaction, memory } = props;
  const sent = { combatantId: entry.id, modifier };
  const result = await sendForAnswer(interaction, (c, scope) => c.rollInitiative(scope, [sent]));
  if (!result.ok) return promptRefusalOf(result, name);
  const key = memoryKeyOf(memory, entry);
  if (key) writeInitiativeModifier(memory.storage, key, modifier);
  props.onRolled();
  return null;
}

// On the prompt the entry is the player's own: a value already there came from the master.
function promptRefusalOf(result: Extract<BoardCommandResult, { ok: false }>, name: string): string {
  if (result.failure === 'initiative_already_set') {
    return `O mestre já deu a iniciativa de ${name}.`;
  }
  return initiativeRollFailureMessage(result.failure, result.retryAfterSeconds);
}
