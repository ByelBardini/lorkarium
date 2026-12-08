import type { CombatDto, SessionMemberDto, TokenDto } from '@lorkarium/contracts';
import { DicesIcon } from 'lucide-react';
import { useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { Button } from '@/components/ui/button';
import { boardCommandFailureMessage, npcRollFailureMessage } from '@/features/board/board-messages';
import { blankNpcEntriesOf, missingInitiativeCount } from '@/lib/initiative-rolls';
import { playerIdsOf } from '@/lib/table-role';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import { missingInitiativeText, npcRollDoneText } from './combat-view';
import { sendForAnswer } from './initiative-roll-command';

/** "Rolando iniciativa" and how many still have to roll ("Faltam 2"), in place of the round and
 *  the turn while the table rolls.
 *
 *  Example: `<InitiativePhaseTitle combat={combat} />` */
export function InitiativePhaseTitle({ combat }: Readonly<{ combat: CombatDto }>) {
  return (
    <p className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
      <span className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
        Rolando iniciativa
      </span>{' '}
      <span className="text-xs text-muted-foreground tabular-nums">
        {missingInitiativeText(missingInitiativeCount(combat))}
      </span>
    </p>
  );
}

export type InitiativePhaseControlsProps = Readonly<{
  combat: CombatDto;
  tokens: readonly TokenDto[];
  members: readonly SessionMemberDto[];
  interaction: StoreApi<BoardInteractionStore>;
  readOnly: boolean;
}>;

/** The master's buttons of the phase: "Começar rodada 1" (turn to the highest, the blank ones at
 *  the end) and "Rolar NPCs" (every blank entry no player runs, in one command), with how the last
 *  of them went, said right under them.
 *
 *  Example: `<InitiativePhaseControls combat={combat} tokens={tokens} members={members} interaction={interaction} readOnly={false} />` */
export function InitiativePhaseControls(props: InitiativePhaseControlsProps): React.JSX.Element {
  const { combat, interaction, readOnly } = props;
  const [status, setStatus] = useState('');
  const npcs = blankNpcEntriesOf(combat, props.tokens, playerIdsOf(props.members));
  const missing = missingInitiativeCount(combat);
  const begin = async (): Promise<void> => {
    const result = await sendForAnswer(interaction, (c, scope) => c.beginRounds(scope));
    setStatus(result.ok ? '' : boardCommandFailureMessage(result.failure));
  };
  const rollNpcs = async (): Promise<void> => {
    const rolls = npcs.map(({ id }) => ({ combatantId: id, modifier: '' }));
    const result = await sendForAnswer(interaction, (c, scope) => c.rollInitiative(scope, rolls));
    if (result.ok) return setStatus(npcRollDoneText(rolls.length));
    setStatus(npcRollFailureMessage(result.failure, result.retryAfterSeconds));
  };
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        size="xl"
        className="h-12"
        disabled={readOnly}
        onClick={() => void begin()}
      >
        Começar rodada 1
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={readOnly || npcs.length === 0}
        onClick={() => void rollNpcs()}
      >
        <DicesIcon aria-hidden="true" />
        Rolar NPCs
      </Button>
      {missing > 0 && (
        <p className="text-xs text-muted-foreground">
          Quem ficar sem iniciativa entra no fim da ordem.
        </p>
      )}
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
        {status}
      </p>
    </div>
  );
}
