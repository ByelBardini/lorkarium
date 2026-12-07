import { CUSTOM_DICE_EVENTS, type CustomDiceChangedDto } from '@lorkarium/contracts';
import type { CustomDicePublisherPort } from '../../modules/custom-dice/custom-dice-publisher.port';
import type { RealtimeServer } from '../../realtime/realtime-server';
import { campaignRoom } from '../../realtime/rooms';

/** Emits each new catalog to the room of its table, and only there (spec §2.6).
 *
 *  Example: `new SocketIoCustomDicePublisher(realtime.io).customDiceChanged({ campaignId, catalog, at })` */
export class SocketIoCustomDicePublisher implements CustomDicePublisherPort {
  constructor(private readonly io: RealtimeServer) {}

  customDiceChanged(event: CustomDiceChangedDto): void {
    this.io.to(campaignRoom(event.campaignId)).emit(CUSTOM_DICE_EVENTS.changed, event);
  }
}
