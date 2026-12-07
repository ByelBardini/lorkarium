import { useEffect } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { DiceHistoryEntry, DiceHistoryStore } from '@/stores/dice-history-store';

/** When the first open mixed-face choice of the history closes (`choice.closesAt`, wall clock),
 *  or `null` when none is open.
 *
 *  Example: `nextChoiceCloseOf(entries) // Date.parse('2026-10-25T20:05:00.000Z')` */
export function nextChoiceCloseOf(entries: readonly DiceHistoryEntry[]): number | null {
  const closes = entries.flatMap((entry) => {
    if (entry.kind !== 'rolled' || !entry.event.choice) return [];
    return [Date.parse(entry.event.choice.closesAt)];
  });
  return closes.length === 0 ? null : Math.min(...closes);
}

/** Closes each open choice of the history when its time is over, by the dice clock: the server
 *  forgot it already, so its mixed faces count nothing. Asks nothing of the server.
 *
 *  Example: `useChoiceExpiry(table.dice, entries, deps.diceClock)` */
export function useChoiceExpiry(
  history: StoreApi<DiceHistoryStore>,
  entries: readonly DiceHistoryEntry[],
  clock: InteractionClock,
): void {
  const closesAt = nextChoiceCloseOf(entries);
  useEffect(() => {
    if (closesAt === null) return;
    const expire = () => history.getState().expireChoices(clock.now());
    return clock.after(Math.max(0, closesAt - clock.now()), expire);
  }, [history, closesAt, clock]);
}
