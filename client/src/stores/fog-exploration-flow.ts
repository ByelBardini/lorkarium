import { EXPLORED_RUNS_MAX, type ExploredRunDto } from '@lorkarium/contracts';
import {
  EXPLORED_SUBDIVISION,
  exploredMapOf,
  mapWithRuns,
  newRunsOf,
  runsOfMap,
  type ExploredMap,
  type ExploredRun,
} from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import { rasterOfView } from '@/lib/explored-raster';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { FogView } from '@/renderer/fog-view';
import type { BoardScope } from '@/services/board-command-sender';
import type { FogCommands } from '@/services/fog-commands';
import type { BoardStore } from './board-store';

/** How long the new runs wait to go together: one `fog:explore` a second at most. */
export const EXPLORE_BATCH_MS = 1000;

export type FogExplorationFlowDeps = Readonly<{
  commands: Pick<FogCommands, 'explore'>;
  clock: InteractionClock;
  /** The grid's board store: the viewer's memory is joined there at once. */
  store: StoreApi<BoardStore>;
  scope: BoardScope;
  /** The player whose tokens look (the viewer); the server takes it from the connection. */
  userId: string;
  /** Whether the table's connection is live: without it the runs wait, none is lost. */
  connected: () => boolean;
}>;

/** `see` each new fog of the player; `stop` sends what waits and ends the flow. */
export type FogExplorationFlow = Readonly<{ see: (fog: FogView) => void; stop: () => void }>;

/** What a player's tokens see goes into their memory: in the store at once (the fog does not
 *  wait for the server), and to the server the runs it does not have yet, joined in one
 *  `explore` each `EXPLORE_BATCH_MS`. A refused or unsent batch is kept for the next one.
 *
 *  Example: `const flow = createFogExplorationFlow(deps); flow.see(view.fog); flow.stop()` */
export function createFogExplorationFlow(deps: FogExplorationFlowDeps): FogExplorationFlow {
  const outbox = new ExplorationOutbox(deps);
  return { see: (fog) => outbox.see(fog), stop: () => outbox.stop() };
}

// The runs joined in the store and not sent yet, and the timer of the next batch.
class ExplorationOutbox {
  private pending: ExploredMap | null = null;
  private cancel: (() => void) | null = null;
  private stopped = false;

  constructor(private readonly deps: FogExplorationFlowDeps) {}

  see(fog: FogView): void {
    if (this.stopped) return;
    const fresh = joinedIntoStore(this.deps, rasterOfView(fog));
    if (!fresh) return;
    this.keep(fresh.runs, fresh.size);
    this.cancel ??= this.deps.clock.after(EXPLORE_BATCH_MS, () => this.flush());
  }

  stop(): void {
    this.stopped = true;
    this.cancel?.();
    this.flush();
  }

  private keep(runs: readonly ExploredRun[], size: ExploredMap): void {
    this.pending = mapWithRuns(this.pending ?? blankOf(size), runs);
  }

  private flush(): void {
    this.cancel = null;
    const waiting = this.pending;
    if (!waiting || !this.deps.connected()) return;
    this.pending = null;
    sendBatches(this.deps, runsOfMap(waiting), (refused) => this.keep(refused, waiting));
  }
}

// The runs of the raster the viewer's memory lacks, joined into the store; `null` when none.
function joinedIntoStore(
  { store, scope, userId }: FogExplorationFlowDeps,
  seen: ExploredMap,
): Readonly<{ runs: ExploredRun[]; size: ExploredMap }> | null {
  const before = store.getState().explored.get(userId);
  const runs = before ? newRunsOf(before, seen) : runsOfMap(seen);
  if (runs.length === 0) return null;
  const event = { ...scope, userId, runs: runs.map(dtoOf) };
  store.getState().apply({ kind: 'fogExplored', event });
  return { runs, size: seen };
}

function sendBatches(
  { commands, scope }: FogExplorationFlowDeps,
  runs: readonly ExploredRun[],
  onRefused: (runs: readonly ExploredRun[]) => void,
): void {
  for (let start = 0; start < runs.length; start += EXPLORED_RUNS_MAX) {
    const batch = runs.slice(start, start + EXPLORED_RUNS_MAX);
    void commands.explore(scope, batch.map(dtoOf)).then((result) => {
      if (!result.ok) onRefused(batch);
    });
  }
}

function blankOf({ width, height }: ExploredMap): ExploredMap {
  return exploredMapOf(width / EXPLORED_SUBDIVISION, height / EXPLORED_SUBDIVISION);
}

function dtoOf([row, start, length]: ExploredRun): ExploredRunDto {
  return [row, start, length];
}
