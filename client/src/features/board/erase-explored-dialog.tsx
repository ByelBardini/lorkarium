import { useId, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { BoardCommandFailure, BoardScope } from '@/services/board-command-sender';
import type { FogCommands } from '@/services/fog-commands';
import { RECONNECTING_TABLE, eraseExploredFailureMessage } from './board-messages';
import type { ExplorerOption } from './explorer-options';

export type EraseExploredDialogProps = Readonly<{
  scope: BoardScope;
  /** Who explored the grid; empty, there is nothing to erase. */
  explorers: readonly ExplorerOption[];
  commands: FogCommands;
  /** `false` while reconnecting: there is no queue, so nothing is sent. */
  connected: boolean;
  onClose: () => void;
}>;

const EVERYONE = 'everyone';
/** "Apagar o que foi visto?" (master): what was explored goes back to black, for everyone or for
 *  one player; it acts at once and closes on ok, a refusal stays in an alert.
 *
 *  Example: `{erasing && <EraseExploredDialog scope={scope} explorers={explorers} commands={commands} connected={live} onClose={close} />}` */
export function EraseExploredDialog(props: EraseExploredDialogProps): React.JSX.Element {
  const { scope, explorers, commands, connected, onClose } = props;
  const [whose, setWhose] = useState(EVERYONE);
  const [failure, setFailure] = useState<BoardCommandFailure | null>(null);
  const [erasing, setErasing] = useState(false);
  const empty = explorers.length === 0;
  const erase = async (): Promise<void> => {
    setErasing(true);
    const result = await commands.resetExplored(scope, whose === EVERYONE ? null : whose);
    setErasing(false);
    if (result.ok) return onClose();
    setFailure(result.failure);
  };
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Apagar o que foi visto?</AlertDialogTitle>
          <AlertDialogDescription>
            {empty
              ? 'Ninguém explorou este grid ainda.'
              : 'O que foi explorado volta para o preto. Não dá para desfazer.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!empty && <WhoseField explorers={explorers} value={whose} onChange={setWhose} />}
        {failure && (
          <Alert variant="destructive" className="px-3.5 py-3 text-sm">
            {eraseExploredFailureMessage(failure)}
          </Alert>
        )}
        {!connected && <p className="text-[13px] text-muted-foreground">{RECONNECTING_TABLE}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>{empty ? 'Fechar' : 'Cancelar'}</AlertDialogCancel>
          {!empty && (
            <AlertDialogAction
              variant="destructive"
              disabled={erasing || !connected}
              aria-busy={erasing}
              onClick={(event) => {
                // Radix closes on the action: the dialog stays until the server answers.
                event.preventDefault();
                void erase();
              }}
            >
              {erasing ? 'Apagando…' : 'Apagar'}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type WhoseFieldProps = Readonly<{
  explorers: readonly ExplorerOption[];
  value: string;
  onChange: (value: string) => void;
}>;

function WhoseField({ explorers, value, onChange }: WhoseFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-[13px] text-label">
        De quem
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EVERYONE}>Todos os jogadores</SelectItem>
          {explorers.map(({ userId, name }) => (
            <SelectItem key={userId} value={userId}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
