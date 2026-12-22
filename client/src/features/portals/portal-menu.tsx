import { useId, useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useBoardInteraction, type BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { pickPortal } from './portal-intents';
import { setPortalHidden } from './use-portal-pair-actions';

/** Where a portal was right clicked: its pair and the viewport point to open the menu at. */
export type PortalMenuRequest = Readonly<{ portalId: string; x: number; y: number }>;

export type PortalMenuProps = Readonly<{
  request: PortalMenuRequest;
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  onClose: () => void;
}>;

/** The master's right click on a portal, with any tool: hide the whole pair or show it, open it in
 *  the portals panel, or delete it. Closing (a choice, Esc, a click away) tells `onClose` and gives
 *  the focus back to where it was (the board).
 *
 *  Example: `{portalMenu && <PortalMenu request={portalMenu} board={board} interaction={interaction} onClose={close} />}` */
export function PortalMenu({ request, board, interaction, onClose }: PortalMenuProps) {
  const nameId = useId();
  const [focusedBefore] = useState(() => document.activeElement);
  const disconnected = useBoardInteraction(interaction, (state) => state.readOnly);
  const portal = useBoard(
    board,
    (state) => state.board?.portals.find(({ id }) => id === request.portalId) ?? null,
  );
  if (!portal) return null;
  const { id, hidden } = portal;
  const edit = (): void => {
    interaction.getState().setTool('portals');
    pickPortal(interaction, id);
  };
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed size-0"
          style={{ left: request.x, top: request.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-labelledby={nameId}
        align="start"
        className="min-w-48"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (focusedBefore instanceof HTMLElement) focusedBefore.focus({ preventScroll: true });
        }}
      >
        <span id={nameId} className="sr-only">
          Ações do portal
        </span>
        <DropdownMenuItem
          disabled={disconnected}
          onSelect={() => void setPortalHidden(interaction, id, !hidden)}
        >
          {hidden ? 'Mostrar aos jogadores' : 'Esconder dos jogadores'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={edit}>Editar portal…</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={disconnected}
          onSelect={() => void interaction.getState().deletePortal(portal)}
        >
          Excluir par
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
