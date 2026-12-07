import type { CustomDieDto } from '@lorkarium/contracts';
import { LoaderCircleIcon } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { CustomDiceFailure } from '@/services/custom-dice-api';
import { customDiceFailureMessage, type CustomDiceLink } from './custom-dice-link';

export type DeleteDieConfirmProps = Readonly<{
  die: CustomDieDto;
  link: CustomDiceLink;
  /** `deleted`: the die is gone, so whoever holds its editor closes it too. */
  onClose: (deleted: boolean) => void;
}>;

/** "Excluir Lork?": the rolls already made keep their copy, a formula with its code stops
 *  rolling. "Excluir" or "Manter"; a refusal stays in the dialog. Mounted only while open.
 *
 *  Example: `{deleting && <DeleteDieConfirm die={deleting} link={link} onClose={close} />}` */
export function DeleteDieConfirm({ die, link, onClose }: DeleteDieConfirmProps): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CustomDiceFailure | null>(null);
  const confirm = async (): Promise<void> => {
    setBusy(true);
    const result = await link.api.deleteDie(link.campaignId, die.id);
    if (result.ok) return onClose(true);
    setBusy(false);
    setFailure(result.failure);
  };
  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Excluir ${die.name}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            As rolagens já feitas continuam no histórico. Uma fórmula com d{die.code} deixa de
            rolar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure && (
          <p role="alert" className="text-sm text-destructive-text">
            {customDiceFailureMessage(failure)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" disabled={busy}>
            Manter
          </AlertDialogCancel>
          {/* Not an AlertDialogAction: it would close before the server answers. */}
          <Button
            size="lg"
            variant="destructive"
            onClick={() => void confirm()}
            disabled={busy || !link.online}
            aria-busy={busy}
          >
            {busy && <LoaderCircleIcon aria-hidden="true" className="animate-spin" />}
            {busy ? 'Excluindo…' : 'Excluir'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
