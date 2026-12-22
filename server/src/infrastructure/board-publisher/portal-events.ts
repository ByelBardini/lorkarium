import type { PortalChange } from '../../modules/scenes/board-publisher.port';
import type { RealtimeServer } from '../../realtime/realtime-server';
import { sceneMastersRoom, sceneRoom } from '../../realtime/rooms';
import { advancedOf } from './advanced-event';

type BroadcastTo = ReturnType<RealtimeServer['to']>;

/** Emits a change of a portal pair to its grid, cut in two: the masters always get it; everyone
 *  else gets nothing of a hidden pair but the version, and sees the pair go when it is hidden and
 *  come when it is shown.
 *
 *  Example: `emitPortalChange(io, { kind: 'created', event })` */
export function emitPortalChange(io: RealtimeServer, change: PortalChange): void {
  const { campaignId, sceneId } = change.event;
  const masters = sceneMastersRoom(campaignId, sceneId);
  emitWhole(io.to(masters), change);
  emitToOthers(io.to(sceneRoom(campaignId, sceneId)).except(masters), change);
}

function emitWhole(to: BroadcastTo, change: PortalChange): void {
  if (change.kind === 'created') to.emit('portal:created', change.event);
  else if (change.kind === 'deleted') to.emit('portal:deleted', change.event);
  else to.emit('portal:updated', change.event);
}

function emitToOthers(to: BroadcastTo, change: PortalChange): void {
  if (change.kind === 'visibility') return emitVisibility(to, change.event);
  const hidden = change.kind === 'deleted' ? change.wasHidden : change.event.portal.hidden;
  if (hidden) to.emit('board:advanced', advancedOf(change.event));
  else emitWhole(to, change);
}

function emitVisibility(
  to: BroadcastTo,
  event: Extract<PortalChange, { kind: 'visibility' }>['event'],
): void {
  if (!event.portal.hidden) {
    to.emit('portal:created', event);
    return;
  }
  const { portal, ...base } = event;
  to.emit('portal:deleted', { ...base, portalId: portal.id });
}
