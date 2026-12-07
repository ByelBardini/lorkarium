import {
  CUSTOM_DIE_SYMBOL_NAME_MAX_LENGTH,
  type CreateCustomDieSymbolRequestDto,
  type CustomDieSymbolDto,
  type MemberColorDto,
} from '@lorkarium/contracts';
import { LoaderCircleIcon, Trash2Icon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ProfileColorField } from '@/features/account/profile-color-field';
import type { CustomDiceFailure, CustomDiceResult } from '@/services/custom-dice-api';
import { customDiceFailureMessage, type CustomDiceLink } from './custom-dice-link';

export type SymbolDialogProps = Readonly<{
  link: CustomDiceLink;
  symbols: readonly CustomDieSymbolDto[];
  /** The symbol being edited; `null` = "Novo símbolo". */
  editing: CustomDieSymbolDto | null;
  onClose: () => void;
}>;

const NO_PAIR = 'none';
const NEW_SYMBOL: CreateCustomDieSymbolRequestDto = { name: '', color: 'gold', cancels: null };

/** "Novo símbolo" or "Editar o símbolo Sucesso": name, color and the symbol it cancels 1 to 1
 *  ("Anula"); an edit also deletes. A refusal stays in the dialog: the name taken under "Nome",
 *  the rest (a symbol still on some face names those dice) above the buttons.
 *
 *  Example: `{symbolChoice && <SymbolDialog link={link} symbols={symbols} editing={null} onClose={close} />}` */
export function SymbolDialog(props: SymbolDialogProps): React.JSX.Element {
  const title = props.editing ? `Editar o símbolo ${props.editing.name}` : 'Novo símbolo';
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Todos os dados da mesa usam a mesma lista: os símbolos somam e se anulam entre dados.
        </DialogDescription>
        <SymbolForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

type FormState = Readonly<{
  values: CreateCustomDieSymbolRequestDto;
  busy: boolean;
  failure: CustomDiceFailure | null;
}>;

function SymbolForm(props: SymbolDialogProps): React.JSX.Element {
  const { editing } = props;
  const [state, setState] = useState<FormState>({
    values: editing
      ? { name: editing.name, color: editing.color, cancels: editing.cancels }
      : NEW_SYMBOL,
    busy: false,
    failure: null,
  });
  const change = (edit: Partial<CreateCustomDieSymbolRequestDto>): void =>
    setState((current) => ({ ...current, values: { ...current.values, ...edit }, failure: null }));
  const run = runOf(props, setState);
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const values = { ...state.values, name: state.values.name.trim() };
    if (values.name === '') return;
    run(() => saveSymbol(props, values));
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <SymbolFields {...props} state={state} onChange={change} />
      <SymbolFooter
        {...props}
        state={state}
        onDelete={
          editing
            ? () => run(() => props.link.api.deleteSymbol(props.link.campaignId, editing.id))
            : undefined
        }
      />
    </form>
  );
}

function saveSymbol(
  { link, editing }: SymbolDialogProps,
  values: CreateCustomDieSymbolRequestDto,
): Promise<CustomDiceResult<unknown>> {
  if (editing) return link.api.updateSymbol(link.campaignId, editing.id, values);
  return link.api.createSymbol(link.campaignId, values);
}

// One write at a time: done, the dialog closes (the list comes back by `customDice:changed`).
function runOf(
  props: SymbolDialogProps,
  setState: (update: (current: FormState) => FormState) => void,
): (write: () => Promise<CustomDiceResult<unknown>>) => void {
  return (write) => {
    setState((current) => ({ ...current, busy: true, failure: null }));
    void write().then((result) => {
      if (result.ok) return props.onClose();
      setState((current) => ({ ...current, busy: false, failure: result.failure }));
    });
  };
}

type FieldsProps = SymbolDialogProps &
  Readonly<{
    state: FormState;
    onChange: (edit: Partial<CreateCustomDieSymbolRequestDto>) => void;
  }>;

function SymbolFields({ state, symbols, editing, link, onChange }: FieldsProps): React.JSX.Element {
  const colorId = useId();
  return (
    <fieldset disabled={!link.online} className="flex flex-col gap-5">
      <SymbolNameField
        state={state}
        autoFocus={editing === null}
        onName={(name) => onChange({ name })}
      />
      <div className="flex flex-col gap-2">
        <span id={colorId} className="text-[13px] text-label">
          Cor
        </span>
        <ProfileColorField
          value={state.values.color}
          onChange={(color: MemberColorDto) => onChange({ color })}
          labelledBy={colorId}
          describedBy={colorId}
        />
      </div>
      <PairField
        value={state.values.cancels}
        others={symbols.filter((symbol) => symbol.id !== editing?.id)}
        onChange={(cancels) => onChange({ cancels })}
      />
    </fieldset>
  );
}

type SymbolNameFieldProps = Readonly<{
  state: FormState;
  autoFocus: boolean;
  onName: (name: string) => void;
}>;

// A blank name keeps "Criar símbolo" off, so the field says so instead of a button off with no reason.
function SymbolNameField({ state, autoFocus, onName }: SymbolNameFieldProps): React.JSX.Element {
  const id = useId();
  const failure = state.failure;
  const taken = failure?.kind === 'symbol_name_taken';
  const nameless = !taken && state.values.name.trim() === '';
  const describedBy = taken ? `${id}-error` : nameless ? `${id}-note` : undefined;
  return (
    <FormField id={id} label="Nome" error={taken ? customDiceFailureMessage(failure) : undefined}>
      <Input
        id={id}
        value={state.values.name}
        maxLength={CUSTOM_DIE_SYMBOL_NAME_MAX_LENGTH}
        autoFocus={autoFocus}
        aria-invalid={taken}
        aria-describedby={describedBy}
        onChange={(event) => onName(event.target.value)}
      />
      {nameless && (
        <p id={`${id}-note`} className="text-[13px] text-muted-foreground">
          Informe o nome do símbolo.
        </p>
      )}
    </FormField>
  );
}

type PairFieldProps = Readonly<{
  value: string | null;
  others: readonly CustomDieSymbolDto[];
  onChange: (cancels: string | null) => void;
}>;

function PairField({ value, others, onChange }: PairFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <FormField
      id={id}
      label="Anula"
      error={undefined}
      hint="Um anula o outro, 1 para 1, no resultado."
    >
      <Select
        value={value ?? NO_PAIR}
        onValueChange={(next) => onChange(next === NO_PAIR ? null : next)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_PAIR}>Nenhum</SelectItem>
          {others.map((symbol) => (
            <SelectItem key={symbol.id} value={symbol.id}>
              {symbol.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

type FooterProps = SymbolDialogProps & Readonly<{ state: FormState; onDelete?: () => void }>;

function SymbolFooter({ state, editing, link, onClose, onDelete }: FooterProps): React.JSX.Element {
  const { busy, failure } = state;
  const blocked = busy || !link.online || state.values.name.trim() === '';
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
      {failure && failure.kind !== 'symbol_name_taken' && (
        <p role="alert" className="w-full text-[13px] text-destructive-text">
          {customDiceFailureMessage(failure, editing?.name)}
        </p>
      )}
      {editing && onDelete && (
        <Button
          type="button"
          variant="ghost"
          disabled={busy || !link.online}
          onClick={onDelete}
          className="mr-auto text-destructive-text"
        >
          <Trash2Icon aria-hidden="true" />
          Excluir {editing.name}
        </Button>
      )}
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" disabled={blocked} aria-busy={busy}>
        {busy && <LoaderCircleIcon aria-hidden="true" className="animate-spin" />}
        {editing ? 'Salvar alterações' : 'Criar símbolo'}
      </Button>
    </div>
  );
}
