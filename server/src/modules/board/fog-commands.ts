import {
  exploreCommandDto,
  resetExploredCommandDto,
  type ExploreAckDto,
} from '@lorkarium/contracts';
import type { RealtimeSocket } from '../../realtime/realtime-server';
import type { ExplorationsService } from '../explorations/explorations.service';
import type { BindCommand } from './board-command-edge';

export type FogCommandsDeps = Readonly<{
  explorations: Pick<ExplorationsService, 'explore' | 'reset'>;
}>;

type FogOk = Extract<ExploreAckDto, { ok: true }>;

/** The explored-memory commands of one connection: the player adds what their tokens see, the
 *  master erases one player or everyone. Who asks comes from the connection (§7.3). Neither waits
 *  for the table's queue: no grid version moves, and the player's row lock already orders two
 *  writes to the same memory.
 *
 *  Example: `bindFogCommands(socket, bind, { explorations })` */
export function bindFogCommands(
  socket: RealtimeSocket,
  bind: BindCommand,
  { explorations }: FogCommandsDeps,
): void {
  socket.on(
    'fog:explore',
    bind(exploreCommandDto, async (userId, command): Promise<FogOk> => {
      await explorations.explore(userId, command.campaignId, command);
      return { ok: true };
    }),
  );
  socket.on(
    'fog:resetExplored',
    bind(resetExploredCommandDto, async (userId, command): Promise<FogOk> => {
      await explorations.reset(userId, command.campaignId, command);
      return { ok: true };
    }),
  );
}
