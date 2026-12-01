import type { TokenDto } from '@lorkarium/contracts';
import { Route } from 'lucide-react';
import { useId } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { featureGate } from '@/features/plans/plan-gate';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import {
  EDIT_PATROL_ROUTE,
  NEEDS_PATROL_HINT,
  PATROL_GROUP_TITLE,
  patrolsSwitchedAnnouncement,
} from '@/features/tokens/patrol-messages';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';

export type TokenPatrolItemsProps = Readonly<{
  /** The token right clicked. */
  token: TokenDto;
  /** The tokens the menu acts on: the selection when the token is in it, else that token. */
  targets: readonly TokenDto[];
  /** Whether the menu acts on this token only: "Editar rota…" draws one token's route. */
  alone: boolean;
  interaction: StoreApi<BoardInteractionStore>;
  /** "Editar rota…": the editor opens on that token. */
  onEditPatrol: (tokenId: string) => void;
}>;

/** The master's "Patrulha ▸": "Editar rota…" (draw the route of the token right clicked, when the
 *  menu acts on it alone) and "Patrulhando" (checked while its patrol runs): starting or pausing
 *  it sends every target that has a route, at once; a token with no route has it off, with
 *  "Desenhe uma patrulha primeiro.".
 *
 *  Example: `{isMaster && <TokenPatrolItems token={token} targets={targets} alone interaction={interaction} onEditPatrol={open} />}` */
export function TokenPatrolItems(props: TokenPatrolItemsProps): React.JSX.Element {
  const { token, targets, interaction } = props;
  const hintId = useId();
  const running = token.patrol !== null && token.patrol.startedAt !== null;
  // A patrol already running may still be paused when the plan has none: only starting is stopped.
  const gate = featureGate(usePlanLimits().table, (limits) => limits.maxPatrols > 0);
  const locked = !gate.open && !running;
  const hint = locked ? gate.hint : token.patrol === null ? NEEDS_PATROL_HINT : null;
  const routeLocked = locked && token.patrol === null;
  const switchPatrols = (): void => {
    const routed = targets.filter(({ patrol }) => patrol !== null);
    const ids = routed.map(({ id }) => id);
    void interaction
      .getState()
      .command((commands, scope) => commands.setTokenPatrolsActive(scope, ids, !running))
      .then((ok) => {
        const names = routed.map(({ name }) => name);
        if (ok) interaction.getState().say(patrolsSwitchedAnnouncement(names, !running));
      });
  };
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Route aria-hidden="true" />
        {PATROL_GROUP_TITLE}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {props.alone && (
          <DropdownMenuItem
            disabled={routeLocked}
            aria-describedby={routeLocked ? hintId : undefined}
            onSelect={() => props.onEditPatrol(token.id)}
          >
            {EDIT_PATROL_ROUTE}
          </DropdownMenuItem>
        )}
        <DropdownMenuCheckboxItem
          checked={running}
          disabled={token.patrol === null || locked}
          aria-describedby={hint === null ? undefined : hintId}
          onSelect={switchPatrols}
        >
          Patrulhando
        </DropdownMenuCheckboxItem>
        {hint !== null && (
          <p id={hintId} className="px-2 py-1 text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
