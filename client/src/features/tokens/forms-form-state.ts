import {
  TOKEN_FORM_NAME_MAX_LENGTH,
  TOKEN_FORMS_MAX,
  tokenFormsDto,
  type BarPhaseDto,
  type TokenDto,
  type TokenFormDto,
  type TokenFrameDto,
  type TokenFramingDto,
} from '@lorkarium/contracts';
import { cellsText } from '@/lib/cells-text';
import { parseBarPhases } from './bar-phases-form-state';

/** One form as the "Formas" tab edits it: the name as typed (validated only on save). */
export type FormDraft = Readonly<{
  id: string;
  name: string;
  imageAssetId: string | null;
  width: number;
  height: number;
  frame: TokenFrameDto;
  /** Which part of the image the round border shows; kept, unused, while square. */
  framing: TokenFramingDto | null;
  /** The phases of the main bar while the token shows this form (none = its image at any value). */
  phases: BarPhaseDto[];
}>;

/** The look the token has now (the "Básico" tab): what the base form copies. */
export type FormLook = Omit<FormDraft, 'id' | 'phases'>;

export type FormsFormValues = Readonly<{
  /** In order: the first is the base. */
  list: readonly FormDraft[];
  /** The form open in the editor under the cards. */
  selectedId: string | null;
  /** Only a list someone touched is sent: untouched, the token keeps its own. */
  edited: boolean;
  /** The form whose round framing is being chosen, in the framing dialog; absent: none. */
  framingFormId?: string | null;
}>;

/** The name problem of each form, by its id. */
export type FormsFormErrors = Readonly<Record<string, string>>;

export type FormsFormResult =
  Readonly<{ ok: true; forms: TokenFormDto[] }> | Readonly<{ ok: false; errors: FormsFormErrors }>;

export const FORM_NAME_PROBLEM = 'Dê um nome à forma.';
/** The key of a form's phase problem in `FormsFormErrors` (its name's is the bare id). */
export function phasesErrorKeyOf(formId: string): string {
  return `${formId}:phases`;
}
const COPY_SUFFIX = ' (cópia)';
const BASE_FALLBACK_NAME = 'Base';

/** No forms yet: the "Novo token" and a token that never had one.
 *
 *  Example: `emptyFormsForm().list // []` */
export function emptyFormsForm(): FormsFormValues {
  return { list: [], selectedId: null, edited: false };
}

/** "Editar token": its forms as they are, the one on the map open (else the base).
 *
 *  Example: `formsFormOf(thoren).selectedId // thoren.activeFormId` */
export function formsFormOf(token: TokenDto): FormsFormValues {
  const list = token.forms.map((form) => ({ ...form }));
  const active = list.find(({ id }) => id === token.activeFormId);
  return { list, selectedId: active?.id ?? list[0]?.id ?? null, edited: false };
}

/** The framing the base form copies from the token: its own, unless "Básico" changed the image
 *  (the framing was of the old one).
 *
 *  Example: `lookFramingOf(form.imageAssetId, token) // token.framing, same image` */
export function lookFramingOf(
  imageAssetId: string | null,
  token: Pick<TokenDto, 'imageAssetId' | 'framing'> | null,
): TokenFramingDto | null {
  return token && token.imageAssetId === imageAssetId ? token.framing : null;
}

/** Whether "Nova forma" (and "Duplicar") still fit under the limit of 8.
 *
 *  Example: `canAddForm(forms) // false with 8` */
export function canAddForm(forms: FormsFormValues): boolean {
  return forms.list.length < TOKEN_FORMS_MAX;
}

/** "Nova forma": a nameless form of the base's size and frame, open in the editor. On a token without forms
 *  the base comes first, a copy of the look it has now, so the original is not lost.
 *
 *  Example: `addForm(emptyFormsForm(), look, randomId).list.length // 2` */
export function addForm(
  forms: FormsFormValues,
  look: FormLook,
  newId: () => string,
): FormsFormValues {
  if (!canAddForm(forms)) return forms;
  // Field by field: the look may be the whole token form, and the DTO is strict.
  const { imageAssetId, width, height, frame, framing } = look;
  const base = forms.list[0] ?? {
    id: newId(),
    name: baseNameOf(look.name),
    imageAssetId,
    width,
    height,
    frame,
    framing,
    phases: [],
  };
  const fresh = {
    id: newId(),
    name: '',
    imageAssetId: null,
    width: base.width,
    height: base.height,
    frame: base.frame,
    framing: null,
    phases: [],
  };
  const list = forms.list.length === 0 ? [base, fresh] : [...forms.list, fresh];
  return { list, selectedId: fresh.id, edited: true };
}

function baseNameOf(tokenName: string): string {
  const name = tokenName.trim().slice(0, TOKEN_FORM_NAME_MAX_LENGTH).trim();
  return name === '' ? BASE_FALLBACK_NAME : name;
}

/** "Duplicar": the copy goes right after it, named "… (cópia)", and opens in the editor.
 *
 *  Example: `duplicateForm(forms, wolf.id, randomId)` */
export function duplicateForm(
  forms: FormsFormValues,
  id: string,
  newId: () => string,
): FormsFormValues {
  const index = forms.list.findIndex((form) => form.id === id);
  const source = forms.list[index];
  if (!source || !canAddForm(forms)) return forms;
  const name = `${source.name.slice(0, TOKEN_FORM_NAME_MAX_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
  const copy = { ...source, id: newId(), name };
  const list = [...forms.list.slice(0, index + 1), copy, ...forms.list.slice(index + 1)];
  return { list, selectedId: copy.id, edited: true };
}

/** "Tornar base": the form moves to the first place; the others keep their order.
 *
 *  Example: `makeBaseForm(forms, wolf.id).list[0].id // wolf.id` */
export function makeBaseForm(forms: FormsFormValues, id: string): FormsFormValues {
  const chosen = forms.list.find((form) => form.id === id);
  if (!chosen || forms.list[0]?.id === id) return forms;
  const list = [chosen, ...forms.list.filter((form) => form.id !== id)];
  return { ...forms, list, edited: true };
}

/** "Excluir forma": never the base; the editor moves to the form before it.
 *
 *  Example: `removeForm(forms, crow.id).selectedId // the form before the crow` */
export function removeForm(forms: FormsFormValues, id: string): FormsFormValues {
  const index = forms.list.findIndex((form) => form.id === id);
  if (index <= 0) return forms;
  const list = forms.list.filter((form) => form.id !== id);
  return { list, selectedId: list[index - 1]?.id ?? null, edited: true };
}

/** A field of one form changed (name, image, size, frame, framing or its phases). A new image
 *  without its own framing drops the old one, as the server does: it framed the old image.
 *
 *  Example: `patchForm(forms, wolf.id, { width: 2, height: 2 })` */
export function patchForm(
  forms: FormsFormValues,
  id: string,
  patch: Partial<Omit<FormDraft, 'id'>>,
): FormsFormValues {
  const list = forms.list.map((form) => (form.id === id ? patchedForm(form, patch) : form));
  return { ...forms, list, edited: true };
}

function patchedForm(form: FormDraft, patch: Partial<Omit<FormDraft, 'id'>>): FormDraft {
  const newImage = patch.imageAssetId !== undefined && patch.imageAssetId !== form.imageAssetId;
  if (!newImage || patch.framing !== undefined) return { ...form, ...patch };
  return { ...form, ...patch, framing: null };
}

/** "Borda" of a form: "Redonda" on a form with an image asks for its framing first (the frame
 *  waits for "Aplicar"); any other choice applies at once.
 *
 *  Example: `chooseFormFrame(forms, wolf.id, 'round').framingFormId // wolf.id, with an image` */
export function chooseFormFrame(
  forms: FormsFormValues,
  id: string,
  frame: TokenFrameDto,
): FormsFormValues {
  const form = forms.list.find((draft) => draft.id === id);
  if (frame === 'round' && form?.imageAssetId) return askFormFraming(forms, id);
  return patchForm(forms, id, { frame });
}

/** "Ajustar enquadramento…": the framing dialog opens on that form.
 *
 *  Example: `askFormFraming(forms, wolf.id).framingFormId // wolf.id` */
export function askFormFraming(forms: FormsFormValues, id: string): FormsFormValues {
  return { ...forms, framingFormId: id };
}

/** "Aplicar borda redonda": the asked form turns round with that framing.
 *
 *  Example: `applyFormFraming(forms, { x: 0.5, y: 0.3, zoom: 1.6 })` */
export function applyFormFraming(
  forms: FormsFormValues,
  framing: TokenFramingDto,
): FormsFormValues {
  const id = forms.framingFormId;
  if (!id) return forms;
  return { ...patchForm(forms, id, { frame: 'round', framing }), framingFormId: null };
}

/** "Cancelar" of the framing dialog: the form stays as it was.
 *
 *  Example: `dropFormFraming(forms).framingFormId // null` */
export function dropFormFraming(forms: FormsFormValues): FormsFormValues {
  return { ...forms, framingFormId: null };
}

/** The card picked: its form opens in the editor (nothing to send).
 *
 *  Example: `selectForm(forms, crow.id)` */
export function selectForm(forms: FormsFormValues, id: string): FormsFormValues {
  return { ...forms, selectedId: id };
}

/** The size under the name of a card: "1×1 casa", "2×2 casas", "0,5×0,5 casa".
 *
 *  Example: `formSizeText({ width: 2, height: 2 }) // '2×2 casas'` */
export function formSizeText({ width, height }: Pick<FormDraft, 'width' | 'height'>): string {
  const unit = width * height > 1 ? 'casas' : 'casa';
  return `${cellsText(width)}×${cellsText(height)} ${unit}`;
}

/** The list → the forms to send, validated by the same DTO as the server; an empty name is
 *  marked on its form.
 *
 *  Example: `const result = parseFormsForm(form.forms); if (result.ok) edit.forms = result.forms` */
export function parseFormsForm(forms: FormsFormValues): FormsFormResult {
  const phaseErrors = phaseErrorsOf(forms.list);
  const parsed = tokenFormsDto.safeParse(forms.list);
  if (parsed.success && Object.keys(phaseErrors).length === 0) {
    return { ok: true, forms: parsed.data };
  }
  const errors: Record<string, string> = { ...phaseErrors };
  for (const { path } of parsed.error?.issues ?? []) {
    const [index, field] = path;
    const form = typeof index === 'number' ? forms.list[index] : undefined;
    if (form && field === 'name') errors[form.id] = FORM_NAME_PROBLEM;
  }
  return { ok: false, errors };
}

function phaseErrorsOf(list: readonly FormDraft[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const form of list) {
    const parsed = parseBarPhases(form.phases);
    if (!parsed.ok) errors[phasesErrorKeyOf(form.id)] = parsed.error;
  }
  return errors;
}
