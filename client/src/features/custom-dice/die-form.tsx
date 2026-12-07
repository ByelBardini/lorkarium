import {
  CUSTOM_DIE_NAME_MAX_LENGTH,
  CUSTOM_DIE_SHAPES,
  type CreateCustomDieRequestDto,
  type CustomDieFaceDto,
  type CustomDieShapeDto,
  type CustomDieSymbolDto,
} from '@lorkarium/contracts';
import { LoaderCircleIcon } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cancelOnEscape } from '@/lib/form-escape';
import type { CustomDiceFailure, CustomDiceResult } from '@/services/custom-dice-api';
import { customDiceFailureMessage } from './custom-dice-link';
import { sentDieOf, withShape, type DieDraft, type DieProblem } from './die-form-draft';
import { FacePanel, FaceStrip, type FaceImageTarget } from './face-panel';

const READ_ONLY_TEXT =
  'Este dado passou do limite do plano da mesa e está só leitura. Ele continua rolando; para editar, exclua outro dado ou suba o plano.';

export type DieFormProps = Readonly<{
  /** `edit` saves a die of the list (code and shape fixed); `new` creates one. */
  mode: 'edit' | 'new';
  label: string;
  initial: DieDraft;
  symbols: readonly CustomDieSymbolDto[];
  images: FaceImageTarget;
  /** A die past the plan: everything shows, nothing is saved. */
  readOnly: boolean;
  /** Offline: the fields stay, nothing is sent. */
  online: boolean;
  /** Beside the title, e.g. "Excluir Lork". */
  action?: ReactNode;
  onSubmit: (die: CreateCustomDieRequestDto) => Promise<CustomDiceResult<unknown>>;
  /** Only `new`: gives up creating. */
  onCancel?: () => void;
}>;

type FormState = Readonly<{
  draft: DieDraft;
  selected: number;
  busy: boolean;
  failure: CustomDiceFailure | null;
}>;

/** A custom die being written, in the sheet of "Dados da mesa": name, code and shape (fixed once
 *  created), the faces side by side and the panel of the chosen one. An edit saves only a change
 *  ("Descartar" and Esc go back to the saved die); a refusal keeps what was typed and says why,
 *  the code taken under "Código". What is sent passes the game-core's rule first.
 *
 *  Example: `<DieForm mode="new" label="Novo dado" initial={newDieDraft()} symbols={symbols} images={images} readOnly={false} online onSubmit={create} onCancel={close} />` */
export function DieForm(props: DieFormProps): React.JSX.Element {
  const fresh: FormState = { draft: props.initial, selected: 0, busy: false, failure: null };
  const [state, setState] = useState<FormState>(fresh);
  // A smaller shape may drop the chosen face: the first one is chosen then.
  const change = (draft: DieDraft): void =>
    setState((current) => {
      const selected = current.selected < draft.faces.length ? current.selected : 0;
      return { ...current, draft, selected, failure: null };
    });
  const sent = sentDieOf(state.draft, props.symbols);
  const problem = sent.ok ? null : sent.problem;
  const dirty = JSON.stringify(state.draft) !== JSON.stringify(props.initial);
  return (
    <form
      noValidate
      aria-label={props.label}
      aria-busy={state.busy}
      data-dirty={dirty || undefined}
      onSubmit={submitOf(props, state, setState)}
      onKeyDown={(event) => cancelOnEscape(event, dirty ? () => setState(fresh) : undefined)}
      className="flex flex-col gap-6"
    >
      <div className="flex items-start gap-3">
        <h2 className="min-w-0 truncate font-display text-2xl font-semibold">{props.label}</h2>
        <div className="ml-auto">{props.action}</div>
      </div>
      {props.readOnly && <p className="text-sm text-muted-foreground">{READ_ONLY_TEXT}</p>}
      <fieldset disabled={props.readOnly || !props.online} className="flex min-w-0 flex-col gap-6">
        <IdentityFields mode={props.mode} state={state} problem={problem} onChange={change} />
        <FaceStrip
          faces={state.draft.faces}
          symbols={props.symbols}
          selected={state.selected}
          onSelect={(selected) => setState((current) => ({ ...current, selected }))}
        />
        <SelectedFace props={props} state={state} onChange={change} />
      </fieldset>
      {!props.readOnly && (
        <FormFooter
          props={props}
          state={state}
          problem={problem}
          dirty={dirty}
          onReset={() => setState(fresh)}
        />
      )}
    </form>
  );
}

function submitOf(
  props: DieFormProps,
  state: FormState,
  setState: (update: (current: FormState) => FormState) => void,
): (event: FormEvent<HTMLFormElement>) => void {
  return (event) => {
    event.preventDefault();
    const sent = sentDieOf(state.draft, props.symbols);
    if (state.busy || !sent.ok || props.readOnly) return;
    setState((current) => ({ ...current, busy: true, failure: null }));
    void props.onSubmit(sent.die).then((result) => {
      setState((current) => ({
        ...current,
        busy: false,
        failure: result.ok ? null : result.failure,
      }));
    });
  };
}

type SelectedFaceProps = Readonly<{
  props: DieFormProps;
  state: FormState;
  onChange: (draft: DieDraft) => void;
}>;

function SelectedFace({ props, state, onChange }: SelectedFaceProps): React.JSX.Element | null {
  const { draft, selected } = state;
  const face = draft.faces[selected];
  if (!face) return null;
  const setFace = (next: CustomDieFaceDto): void =>
    onChange({
      ...draft,
      faces: draft.faces.map((each, index) => (index === selected ? next : each)),
    });
  return (
    <FacePanel
      key={selected}
      face={face}
      index={selected}
      symbols={props.symbols}
      images={props.images}
      onChange={setFace}
    />
  );
}

type IdentityFieldsProps = Readonly<{
  mode: 'edit' | 'new';
  state: FormState;
  /** Why the die cannot be sent yet; the name's and the code's show under their field. */
  problem: DieProblem | null;
  onChange: (draft: DieDraft) => void;
}>;

function IdentityFields({ mode, state, problem, onChange }: IdentityFieldsProps) {
  const nameId = useId();
  const codeId = useId();
  const { draft } = state;
  const fixed = mode === 'edit';
  const nameNote = problem?.field === 'name' ? problem.message : null;
  const codeNote = codeNoteOf(state, problem);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[1fr_7rem_6rem] gap-4">
        <FormField id={nameId} label="Nome" error={undefined}>
          <Input
            id={nameId}
            value={draft.name}
            maxLength={CUSTOM_DIE_NAME_MAX_LENGTH}
            autoFocus={!fixed}
            aria-describedby={nameNote ? `${nameId}-note` : undefined}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
          {nameNote && <FieldNote id={`${nameId}-note`} text={nameNote} refused={false} />}
        </FormField>
        <CodeField
          id={codeId}
          state={state}
          note={codeNote}
          fixed={fixed}
          onCode={(code) => onChange({ ...draft, code })}
        />
        <ShapeField
          value={draft.shape}
          fixed={fixed}
          onShape={(shape) => onChange(withShape(draft, shape))}
        />
      </div>
      {codeNote ? (
        <FieldNote id={`${codeId}-note`} text={codeNote.text} refused={codeNote.refused} />
      ) : (
        <FormulaHint code={draft.code} fixed={fixed} />
      )}
    </div>
  );
}

/** What the line under the code says instead of the formula: why the code does not serve. */
type CodeNote = Readonly<{ text: string; refused: boolean }>;

// A code typed and refused (here or by the server) is an error; one not typed yet is only a hint.
function codeNoteOf(state: FormState, problem: DieProblem | null): CodeNote | null {
  const code = state.draft.code.trim();
  if (state.failure?.kind === 'code_taken') {
    return { text: customDiceFailureMessage(state.failure, code), refused: true };
  }
  if (problem?.field !== 'code') return null;
  return { text: problem.message, refused: code !== '' };
}

function FieldNote({
  id,
  text,
  refused,
}: Readonly<{ id: string; text: string; refused: boolean }>) {
  const tone = refused ? 'text-destructive-text' : 'text-muted-foreground';
  return (
    <p id={id} className={`text-[13px] ${tone}`}>
      {text}
    </p>
  );
}

function FormulaHint({ code, fixed }: Readonly<{ code: string; fixed: boolean }>) {
  return (
    <p className="text-sm text-muted-foreground">
      Na fórmula: <code className="font-mono text-foreground">2d{code}</code>.{' '}
      {fixed ? 'Código e forma são fixos.' : 'Código e forma não mudam depois de criar.'}
    </p>
  );
}

type CodeFieldProps = Readonly<{
  id: string;
  state: FormState;
  note: CodeNote | null;
  fixed: boolean;
  onCode: (code: string) => void;
}>;

// The note is drawn under the three fields, where it has the sheet's width.
function CodeField({ id, state, note, fixed, onCode }: CodeFieldProps): React.JSX.Element {
  const refused = note?.refused === true;
  return (
    <FormField id={id} label="Código" error={undefined}>
      <Input
        id={id}
        value={state.draft.code}
        maxLength={8}
        disabled={fixed}
        aria-invalid={refused}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(event) => onCode(event.target.value.trim())}
        className="font-mono"
      />
    </FormField>
  );
}

type ShapeFieldProps = Readonly<{
  value: CustomDieShapeDto;
  fixed: boolean;
  onShape: (shape: CustomDieShapeDto) => void;
}>;

function ShapeField({ value, fixed, onShape }: ShapeFieldProps): React.JSX.Element {
  const id = useId();
  const pick = (next: string): void => {
    const shape = CUSTOM_DIE_SHAPES.find((each) => each === next);
    if (shape) onShape(shape);
  };
  return (
    <FormField id={id} label="Forma" error={undefined}>
      <Select value={value} disabled={fixed} onValueChange={pick}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CUSTOM_DIE_SHAPES.map((shape) => (
            <SelectItem key={shape} value={shape}>
              {shape}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

type FormFooterProps = Readonly<{
  props: DieFormProps;
  state: FormState;
  /** Why the die cannot be sent yet; a face's shows beside the buttons. */
  problem: DieProblem | null;
  dirty: boolean;
  onReset: () => void;
}>;

function FormFooter({ props, state, problem, dirty, onReset }: FormFooterProps): React.JSX.Element {
  const reasonId = useId();
  const editing = props.mode === 'edit';
  const { busy, failure } = state;
  const blocked = busy || !props.online || problem !== null || (editing && !dirty);
  const faceProblem = problem?.field === 'faces' ? problem.message : null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
      {failure && failure.kind !== 'code_taken' && (
        <p role="alert" className="mr-auto text-[13px] text-destructive-text">
          {customDiceFailureMessage(failure)}
        </p>
      )}
      {faceProblem && (
        <p id={reasonId} className="mr-auto text-[13px] text-destructive-text">
          {faceProblem}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={busy || (editing && !dirty)}
        onClick={editing ? onReset : props.onCancel}
      >
        {editing ? 'Descartar' : 'Cancelar'}
      </Button>
      <Button
        type="submit"
        disabled={blocked}
        aria-busy={busy}
        aria-describedby={faceProblem ? reasonId : undefined}
      >
        {busy && <LoaderCircleIcon aria-hidden="true" className="animate-spin" />}
        {submitLabel(editing, busy)}
      </Button>
    </div>
  );
}

function submitLabel(editing: boolean, busy: boolean): string {
  if (busy) return 'Salvando…';
  return editing ? 'Salvar alterações' : 'Criar dado';
}
