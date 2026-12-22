import type { BoardStateDto } from '@lorkarium/contracts';
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { Button } from '@/components/ui/button';
import { portalCrossFailureMessage } from '@/features/board/board-messages';
import { roomPanelInsetClass } from '@/lib/room-panel-inset';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import { useBoardInteraction, type BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { watchPortalCrossing, type PortalQuestion } from '@/stores/portal-crossing-flow';
import { useRoomLayout, type RoomLayoutStore } from '@/stores/room-layout-store';

export type CrossingPromptProps = Readonly<{
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  /** Where the panel and the chat are: the bar stays clear of both. */
  roomLayout: StoreApi<RoomLayoutStore>;
}>;

const OFFLINE_TEXT = 'Sem conexão com a mesa. Reconectando…';
const NAMES_SHOWN = 5;
const NAME_LIST = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** "Atravessar Escada da torre?": the bar at the foot of the board for whoever stopped their
 *  tokens on a portal. It never takes the focus nor blocks the board; it is born and goes with
 *  `watchPortalCrossing`, which runs while this is mounted (not for a spectator).
 *
 *  Example: `<CrossingPrompt board={table.board} interaction={interaction} roomLayout={roomLayout} />` */
export function CrossingPrompt({ board, interaction, roomLayout }: CrossingPromptProps) {
  useEffect(() => watchPortalCrossing(board, interaction), [board, interaction]);
  const question = useBoardInteraction(interaction, (state) => state.portalQuestion);
  const offline = useBoardInteraction(interaction, (state) => state.readOnly);
  const state = useBoard(board, (current) => current.board);
  const title = question && titleOf(state, question);
  const names = question && title ? crowdTextOf(state, question.tokenIds) : '';
  return (
    <>
      <p role="status" aria-label="Portal" className="sr-only">
        {title && [title, names].filter(Boolean).join(' ')}
      </p>
      {question && title && (
        <PromptPlace roomLayout={roomLayout}>
          <PromptBar
            title={title}
            detail={offline ? OFFLINE_TEXT : names}
            question={question}
            offline={offline}
            onStay={() => interaction.getState().stayOnPortal()}
            onCross={() => void interaction.getState().crossPortal()}
          />
        </PromptPlace>
      )}
    </>
  );
}

type PromptPlaceProps = Readonly<{
  roomLayout: StoreApi<RoomLayoutStore>;
  children: React.ReactNode;
}>;

// The lane of the chat bar, just above it; the open chat takes the foot, so the question goes to
// the top. Above the previews of new messages (z-10), which would cover the buttons.
function PromptPlace({ roomLayout, children }: PromptPlaceProps): React.JSX.Element {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const panel = useRoomLayout(roomLayout, (state) => state.panel);
  const focus = useRoomLayout(roomLayout, (state) => state.focus);
  const chatOpen = useRoomLayout(roomLayout, (state) => state.chat === 'open');
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-10 flex justify-center px-4',
        desktop && chatOpen ? 'top-14' : 'bottom-16',
        desktop && !focus ? 'left-16.5' : 'left-0',
        desktop ? roomPanelInsetClass({ panel, focus }) : 'right-0',
      )}
    >
      {children}
    </div>
  );
}

type PromptBarProps = Readonly<{
  title: string;
  detail: string;
  question: PortalQuestion;
  offline: boolean;
  onStay: () => void;
  onCross: () => void;
}>;

// `aria-disabled`, not `disabled`: the button pressed keeps the focus for the next try.
function PromptBar(props: PromptBarProps): React.JSX.Element {
  const { title, detail, question, offline } = props;
  const titleId = useId();
  const bar = useFocusGivenBack();
  const { sending, failure } = question;
  const stopped = { 'aria-disabled': sending || offline, className: STOPPED_CLASS };
  return (
    <section
      ref={bar}
      aria-labelledby={titleId}
      className="pointer-events-auto flex w-full max-w-md flex-col gap-3 border border-border bg-card p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="font-display text-xl break-words">
          {title}
        </h2>
        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        {failure && !offline && (
          <p role="alert" className="text-sm text-destructive-text">
            {portalCrossFailureMessage(failure)}
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" {...stopped} onClick={props.onStay}>
          Ficar
        </Button>
        <Button type="button" aria-busy={sending} {...stopped} onClick={props.onCross}>
          {sending ? 'Atravessando…' : 'Atravessar'}
        </Button>
      </div>
    </section>
  );
}

const STOPPED_CLASS = 'aria-disabled:pointer-events-none aria-disabled:opacity-50';

// Gone with the focus on one of its buttons, the bar gives it back to where it came from (the
// board): the arrows keep moving the token.
function useFocusGivenBack(): React.RefObject<HTMLElement | null> {
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    let cameFrom: EventTarget | null = null;
    const remember = ({ relatedTarget }: FocusEvent): void => {
      if (relatedTarget instanceof Node && element.contains(relatedTarget)) return;
      cameFrom = relatedTarget;
    };
    element.addEventListener('focusin', remember);
    return () => {
      element.removeEventListener('focusin', remember);
      if (!element.contains(document.activeElement)) return;
      if (cameFrom instanceof HTMLElement) cameFrom.focus({ preventScroll: true });
    };
  }, []);
  return bar;
}

// `null` when the pair is not on the board shown (another grid on its way).
function titleOf(board: BoardStateDto | null, { portalId }: PortalQuestion): string | null {
  const pair = board?.portals.find(({ id }) => id === portalId);
  return pair ? `Atravessar ${pair.name ?? 'o portal'}?` : null;
}

// "Vão 3 tokens: Lyra, Lobo cinzento e Bram."; nothing for one.
function crowdTextOf(board: BoardStateDto | null, tokenIds: readonly string[]): string {
  if (tokenIds.length < 2) return '';
  const names = tokenIds.map((tokenId) => board?.tokens.find(({ id }) => id === tokenId)?.name);
  const known = names.filter((name) => name !== undefined);
  const rest = known.length - NAMES_SHOWN;
  const listed =
    rest > 0 ? `${known.slice(0, NAMES_SHOWN).join(', ')} e mais ${rest}` : NAME_LIST.format(known);
  return `Vão ${tokenIds.length} tokens: ${listed}.`;
}
