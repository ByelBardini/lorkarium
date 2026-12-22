import { CommandRateLimitedError } from '../modules/board/board.error';
import type { PortalCommandsDeps } from '../modules/board/portal-commands';
import { createPortalsModule, type PortalsModuleOptions } from '../modules/portals/portals.plugin';
import { AnsweredActions } from '../realtime/answered-actions';
import { CommandRateGuard } from '../realtime/command-rate-guard';
import { PORTAL_CROSS_RATE } from '../realtime/command-rate.bo';

/** What the board gateway needs for the `portal:*` commands: the two services, the crossing bucket
 *  and the answers already given.
 *
 *  Example: `createBoardModule({ ..., portals: buildPortals({ ...shared, sceneWalls }) })` */
export function buildPortals(options: PortalsModuleOptions): PortalCommandsDeps {
  const { service: pairs, crossing } = createPortalsModule(options);
  const crossRate = new CommandRateGuard(
    options.clock,
    (socketId, retryAfterSeconds) => new CommandRateLimitedError(socketId, retryAfterSeconds),
    PORTAL_CROSS_RATE,
  );
  return { pairs, crossing, crossRate, answered: new AnsweredActions() };
}
