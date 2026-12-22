import type { BoardAdvancedDto } from '@lorkarium/contracts';
import type { GridEventBase } from '../../modules/scenes/locked-scene';

/** What an audience hears of a change it may not see: only that the grid is at a new version, so
 *  its count has no gap.
 *
 *  Example: `to.emit('board:advanced', advancedOf(event))` */
export function advancedOf(event: GridEventBase): BoardAdvancedDto {
  const { campaignId, sceneId, version, at } = event;
  return { campaignId, sceneId, version, at };
}
