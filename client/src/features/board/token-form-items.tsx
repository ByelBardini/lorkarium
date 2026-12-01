import { TOKEN_FORMS_MAX, type TokenDto, type TokenFormDto } from '@lorkarium/contracts';
import { useId } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from '@/components/ui/dropdown-menu';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';
import { useViewerTokenRights } from './table-token-rights';

export const FORM_SECTION_TITLE = 'Forma';
export const EDIT_FORMS_LABEL = 'Editar formas…';

export type TokenFormItemsProps = Readonly<{
  token: TokenDto;
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  /** "Editar formas…": the token whose dialog opens on the Formas tab. Absent: no such item. */
  onEditForms?: (tokenId: string) => void;
}>;

/** The "Forma" section of the token menu's "Aparência ▸" for whoever controls a token with forms:
 *  a separator, the label, one radio per form (the active one checked, the key 1–8 beside the
 *  others) that switches to it, and "Editar formas…" for whoever may edit the token. Nothing
 *  without forms or without control.
 *
 *  Example: `<TokenFormItems token={token} board={board} interaction={interaction} onEditForms={open} />` */
export function TokenFormItems(props: TokenFormItemsProps): React.JSX.Element | null {
  const { token, board, interaction, onEditForms } = props;
  const rights = useViewerTokenRights(board);
  const titleId = useId();
  if (!token.canControl || token.forms.length === 0) return null;
  const choose = (formId: string): void => {
    const scene = board.getState().board?.scene;
    if (scene) void interaction.getState().setTokenForm({ token, formId, scene });
  };
  const editForms = onEditForms && rights.of(token).edit ? onEditForms : null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel id={titleId}>{FORM_SECTION_TITLE}</DropdownMenuLabel>
      <FormRadios
        titleId={titleId}
        forms={token.forms}
        activeFormId={token.activeFormId}
        onChoose={choose}
      />
      {editForms && (
        <DropdownMenuItem onSelect={() => editForms(token.id)}>{EDIT_FORMS_LABEL}</DropdownMenuItem>
      )}
    </>
  );
}

type FormRadiosProps = Readonly<{
  titleId: string;
  forms: readonly TokenFormDto[];
  activeFormId: string | null;
  onChoose: (formId: string) => void;
}>;

// The key of a form is its place in the list; the active one needs none.
function FormRadios(props: FormRadiosProps): React.JSX.Element {
  const { forms, activeFormId, onChoose } = props;
  return (
    <DropdownMenuRadioGroup aria-labelledby={props.titleId} value={activeFormId ?? ''}>
      {forms.slice(0, TOKEN_FORMS_MAX).map((form, index) => (
        <DropdownMenuRadioItem key={form.id} value={form.id} onSelect={() => onChoose(form.id)}>
          {form.name}
          {form.id !== activeFormId && <DropdownMenuShortcut>{index + 1}</DropdownMenuShortcut>}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}
