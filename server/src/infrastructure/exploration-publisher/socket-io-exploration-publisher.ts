import type { FogExplorationResetEventDto, FogExploredEventDto } from '@lorkarium/contracts';
import type { ExplorationPublisher } from '../../modules/explorations/exploration-publisher.port';
import type { RealtimeServer } from '../../realtime/realtime-server';
import { sceneRoom } from '../../realtime/rooms';

/** `fog:explored` and `fog:explorationReset` to the whole room of the grid, the sender included:
 *  the memory is no secret (the map already reaches the player whole), and the spectator follows.
 *
 *  Example: `new SocketIoExplorationPublisher(realtime.io).explored(event)` */
export class SocketIoExplorationPublisher implements ExplorationPublisher {
  constructor(private readonly io: RealtimeServer) {}

  explored(event: FogExploredEventDto): void {
    this.io.to(sceneRoom(event.campaignId, event.sceneId)).emit('fog:explored', event);
  }

  explorationReset(event: FogExplorationResetEventDto): void {
    this.io.to(sceneRoom(event.campaignId, event.sceneId)).emit('fog:explorationReset', event);
  }
}
