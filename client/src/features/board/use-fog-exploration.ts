import { useEffect, useRef } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { FogView } from '@/renderer/fog-view';
import type { FogCommands } from '@/services/fog-commands';
import { useBoard, type BoardStore, type BoardStoreState } from '@/stores/board-store';
import { createFogExplorationFlow, type FogExplorationFlow } from '@/stores/fog-exploration-flow';

export type FogExplorationDeps = Readonly<{
  board: StoreApi<BoardStore>;
  /** The fog shown now (`BoardView.fog`): `null` when nothing is hidden. */
  fog: FogView | null;
  /** The table's fog commands; absent (a canvas of no table), nothing is recorded. */
  commands?: Pick<FogCommands, 'explore'>;
  clock: InteractionClock;
  /** Whether the table's connection is live (absent: always). */
  connected?: () => boolean;
}>;

const ALWAYS_CONNECTED = (): boolean => true;

/** Records what this player's tokens see into their memory of the grid, while the viewer is a
 *  player and the scene has sight and remembers it. Never the master (a master's fog is the
 *  preview's) nor a spectator. One flow per grid and player; leaving sends what waits.
 *
 *  Example: `useFogExploration({ board, fog: view?.fog ?? null, commands, clock })` */
export function useFogExploration(deps: FogExplorationDeps): void {
  const target = useBoard(deps.board, recordingKeyOf);
  const userId = target?.split(' ')[2];
  const own = useBoard(deps.board, (state) => (userId ? state.explored.get(userId) : undefined));
  const flow = useExplorationFlow(deps, target);
  const { fog } = deps;
  useEffect(() => {
    if (fog) flow.current?.see(fog);
  }, [fog, own, flow, target]);
}

// The flow of the recording target ("campaign scene user"), stopped when it changes or leaves.
function useExplorationFlow(
  { board, commands, clock, connected }: FogExplorationDeps,
  target: string | null,
): React.RefObject<FogExplorationFlow | null> {
  const live = useLatest(connected ?? ALWAYS_CONNECTED);
  const flow = useRef<FogExplorationFlow | null>(null);
  useEffect(() => {
    const [campaignId, sceneId, userId] = target ? target.split(' ') : [];
    if (!commands || !campaignId || !sceneId || !userId) return;
    const scope = { campaignId, sceneId };
    const isLive = (): boolean => live.current();
    const created = createFogExplorationFlow({
      commands,
      clock,
      store: board,
      scope,
      userId,
      connected: isLive,
    });
    flow.current = created;
    return () => {
      flow.current = null;
      created.stop();
    };
  }, [board, commands, clock, live, target]);
  return flow;
}

// The last value given, read when the flow asks: a new callback each render does not restart it.
function useLatest<T>(value: T): React.RefObject<T> {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}

// Who records where, as "campaign scene user"; `null` when nobody does. A text key, not an
// object: a selector that hands back a new object each call loops the render.
function recordingKeyOf({ campaignId, board }: BoardStoreState): string | null {
  if (!board || board.viewer.role !== 'player') return null;
  const { scene, viewer } = board;
  if (scene.vision === 'off' || !scene.rememberExplored) return null;
  return `${campaignId} ${scene.id} ${viewer.userId}`;
}
