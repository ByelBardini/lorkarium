import type { FogExplorationResetEventDto, FogExploredEventDto } from '@lorkarium/contracts';

/** Sends the explored memory to the room of its grid, only after the commit. Adapter in
 *  `server/src/infrastructure/`. */
export interface ExplorationPublisher {
  /** `fog:explored`: the strips one player just added, to everyone on the grid. */
  explored(event: FogExploredEventDto): void;
  /** `fog:explorationReset`: the master erased the memory of one player (`userId`) or of all. */
  explorationReset(event: FogExplorationResetEventDto): void;
}
