import type { FogExplorationResetEventDto, FogExploredEventDto } from '@lorkarium/contracts';
import type { ExplorationPublisher } from '../../src/modules/explorations/exploration-publisher.port';

/** Keeps every event published, in order, and writes `publish` to the journal it shares.
 *
 *  Example: `const publisher = new FakeExplorationPublisher(journal); publisher.explored // [event]` */
export class FakeExplorationPublisher implements ExplorationPublisher {
  readonly exploredEvents: FogExploredEventDto[] = [];
  readonly resetEvents: FogExplorationResetEventDto[] = [];

  constructor(private readonly journal: string[] = []) {}

  explored(event: FogExploredEventDto): void {
    this.journal.push('publish');
    this.exploredEvents.push(event);
  }

  explorationReset(event: FogExplorationResetEventDto): void {
    this.journal.push('publish');
    this.resetEvents.push(event);
  }
}
