import {
  CUSTOM_DICE_EVENTS,
  customDiceChangedDto,
  type CustomDiceCatalogDto,
} from '@lorkarium/contracts';
import type { RealtimeTransport, Unsubscribe } from './realtime-transport';
import { namesTable } from './table-event-scope';

export type CustomDiceCatalogListener = (catalog: CustomDiceCatalogDto) => void;

/** The `customDice:changed` of one table, already validated: the whole catalog after any write.
 *
 *  Example: `const stop = events.onChanged(campaignId, (catalog) => store.setState({ catalog }))` */
export interface CustomDiceEvents {
  onChanged(campaignId: string, listener: CustomDiceCatalogListener): Unsubscribe;
}

/** `CustomDiceEvents` over the realtime transport: another table's event costs one field read,
 *  and an event outside its DTO is dropped (the next write, or the next `list`, brings it back).
 *
 *  Example: `new RealtimeCustomDiceEvents(transport).onChanged(campaignId, listener)` */
export class RealtimeCustomDiceEvents implements CustomDiceEvents {
  constructor(private readonly transport: RealtimeTransport) {}

  onChanged(campaignId: string, listener: CustomDiceCatalogListener): Unsubscribe {
    return this.transport.on(CUSTOM_DICE_EVENTS.changed, (payload) => {
      if (!namesTable(payload, campaignId)) return;
      const parsed = customDiceChangedDto.safeParse(payload);
      if (parsed.success) listener(parsed.data.catalog);
    });
  }
}
