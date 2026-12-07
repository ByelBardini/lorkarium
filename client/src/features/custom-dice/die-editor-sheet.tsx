import type {
  CreateCustomDieRequestDto,
  CustomDiceCatalogDto,
  CustomDieDto,
} from '@lorkarium/contracts';
import { Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { keepOpenOnChangedForm } from '@/lib/form-escape';
import type { CustomDiceLink } from './custom-dice-link';
import { DeleteDieConfirm } from './delete-die-confirm';
import { DieForm } from './die-form';
import { dieDraftOf, newDieDraft } from './die-form-draft';
import type { FaceImageTarget } from './face-panel';

/** What the editor sheet holds: a new die being written, or one of the list. */
export type DieChoice = Readonly<{ kind: 'new' }> | Readonly<{ kind: 'edit'; dieId: string }>;

export type DieEditorSheetProps = Readonly<{
  link: CustomDiceLink;
  catalog: CustomDiceCatalogDto;
  /** `null` = the sheet is closed. */
  choice: DieChoice | null;
  onChoose: (choice: DieChoice | null) => void;
}>;

/** The sheet on the right of "Dados da mesa": the form of the die a card opened (with "Excluir")
 *  or the one of "Novo dado". It closes by its ×, Esc on an untouched form or a click outside; a
 *  die that leaves the list (deleted here or by another master) closes it.
 *
 *  Example: `<DieEditorSheet link={link} catalog={catalog} choice={choice} onChoose={setChoice} />` */
export function DieEditorSheet(props: DieEditorSheetProps): React.JSX.Element {
  const { choice, catalog } = props;
  const open =
    choice?.kind === 'edit' ? catalog.dice.find((die) => die.id === choice.dieId) : undefined;
  const shown = choice?.kind === 'new' || open !== undefined;
  return (
    <Sheet open={shown} onOpenChange={(next) => !next && props.onChoose(null)}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto p-6 pt-12 data-[side=right]:sm:max-w-xl"
        onEscapeKeyDown={keepOpenOnChangedForm}
      >
        <SheetTitle className="sr-only">{open ? `Editar ${open.name}` : 'Novo dado'}</SheetTitle>
        <SheetDescription className="sr-only">
          Nome, código, forma e o que cada face dá.
        </SheetDescription>
        {open ? <EditDie {...props} die={open} /> : choice?.kind === 'new' && <NewDie {...props} />}
      </SheetContent>
    </Sheet>
  );
}

function imagesOf(link: CustomDiceLink): FaceImageTarget {
  return { campaignId: link.campaignId, assets: link.assets };
}

// Created, the sheet closes: `customDice:changed` already puts the card on the page.
function NewDie({ link, catalog, onChoose }: DieEditorSheetProps): React.JSX.Element {
  const create = async (die: CreateCustomDieRequestDto) => {
    const result = await link.api.createDie(link.campaignId, die);
    if (result.ok) onChoose(null);
    return result;
  };
  return (
    <DieForm
      mode="new"
      label="Novo dado"
      initial={newDieDraft()}
      symbols={catalog.symbols}
      images={imagesOf(link)}
      readOnly={false}
      online={link.online}
      onSubmit={create}
      onCancel={() => onChoose(null)}
    />
  );
}

function EditDie(props: DieEditorSheetProps & Readonly<{ die: CustomDieDto }>): React.JSX.Element {
  const { link, catalog, die, onChoose } = props;
  const [deleting, setDeleting] = useState(false);
  const save = ({ name, faces }: CreateCustomDieRequestDto) =>
    link.api.updateDie(link.campaignId, die.id, { name, faces });
  return (
    <>
      <DieForm
        // A confirmed save (or another master's) arrives as a new die: the form restarts from it.
        key={JSON.stringify(die)}
        mode="edit"
        label={die.name}
        initial={dieDraftOf(die)}
        symbols={catalog.symbols}
        images={imagesOf(link)}
        readOnly={die.planLocked}
        online={link.online}
        action={
          <DeleteButton die={die} disabled={!link.online} onDelete={() => setDeleting(true)} />
        }
        onSubmit={save}
      />
      {deleting && (
        <DeleteDieConfirm
          die={die}
          link={link}
          onClose={(deleted) => (deleted ? onChoose(null) : setDeleting(false))}
        />
      )}
    </>
  );
}

type DeleteButtonProps = Readonly<{ die: CustomDieDto; disabled: boolean; onDelete: () => void }>;

function DeleteButton({ die, disabled, onDelete }: DeleteButtonProps): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={onDelete}
      className="text-destructive-text"
    >
      <Trash2Icon aria-hidden="true" />
      Excluir {die.name}
    </Button>
  );
}
