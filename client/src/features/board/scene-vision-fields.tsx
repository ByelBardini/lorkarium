import type { SceneVisionDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { SegmentField } from '@/components/segment-field';
import { SwitchField } from '@/components/switch-field';
import { Button } from '@/components/ui/button';
import type { BoardScope, TableBoardCommands } from '@/services/table-board-commands';
import { EraseExploredDialog } from './erase-explored-dialog';
import type { ExplorerOption } from './explorer-options';
import {
  REMEMBER_EXPLORED_HINT,
  REMEMBER_EXPLORED_OFF_HINT,
  VISION_HINT,
  VISION_OPTIONS,
} from './grid-form';

export type SceneVisionFieldsProps = Readonly<{
  scope: BoardScope;
  commands: TableBoardCommands;
  /** Who has a memory of this grid, for "Apagar o que foi visto…". */
  explorers: readonly ExplorerOption[];
  connected: boolean;
  vision: SceneVisionDto;
  rememberExplored: boolean;
  onVision: (vision: SceneVisionDto) => void;
  onRememberExplored: (remember: boolean) => void;
}>;

/** The "Visão" tab: the vision of the tokens, whether the dark remembers what was seen, and the
 *  erase of that memory. With the vision Desligada in the form (not the saved one) the two wait.
 *
 *  Example: `<SceneVisionFields scope={scope} commands={commands} explorers={explorers} connected vision={vision} rememberExplored onVision={setVision} onRememberExplored={setRemember} />` */
export function SceneVisionFields(props: SceneVisionFieldsProps): React.JSX.Element {
  const { scope, commands, explorers, connected, vision } = props;
  const visionOff = vision === 'off';
  return (
    <div className="flex flex-col gap-5">
      <SegmentField
        legend="Visão dos tokens"
        value={vision}
        options={VISION_OPTIONS}
        onChange={props.onVision}
        hint={VISION_HINT}
        fill
      />
      <SwitchField
        label="Lembrar o que foi visto"
        hint={visionOff ? REMEMBER_EXPLORED_OFF_HINT : REMEMBER_EXPLORED_HINT}
        checked={props.rememberExplored}
        disabled={visionOff}
        onCheckedChange={props.onRememberExplored}
      />
      <EraseExploredField
        scope={scope}
        explorers={explorers}
        commands={commands}
        connected={connected}
        disabled={visionOff}
      />
    </div>
  );
}

type EraseExploredFieldProps = Readonly<{
  scope: BoardScope;
  explorers: readonly ExplorerOption[];
  commands: TableBoardCommands;
  connected: boolean;
  disabled: boolean;
}>;

// Acts at once, apart from "Salvar cena": the confirmation is its own dialog.
function EraseExploredField(props: EraseExploredFieldProps): React.JSX.Element {
  const { disabled, ...dialog } = props;
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        Apagar o que foi visto…
      </Button>
      <p className="text-xs text-muted-foreground">
        Volta para o preto o que os jogadores já exploraram neste grid.
      </p>
      {open && <EraseExploredDialog {...dialog} onClose={() => setOpen(false)} />}
    </div>
  );
}
