import {
  createPortalCommandDto,
  crossPortalCommandDto,
  deletePortalCommandDto,
  setPortalHiddenCommandDto,
  updatePortalCommandDto,
} from '@lorkarium/contracts';
import type { z } from 'zod';
import type { AnsweredActions } from '../../realtime/answered-actions';
import type { CampaignCommandQueue } from '../../realtime/campaign-command-queue';
import type { CommandRateGuard } from '../../realtime/command-rate-guard';
import type { RealtimeSocket } from '../../realtime/realtime-server';
import type { PortalCrossingService } from '../portals/portal-crossing.service';
import type { PortalsService } from '../portals/portals.service';
import {
  versionOf,
  type BindCommand,
  type CampaignCommand,
  type CommandOk,
  type Handler,
} from './board-command-edge';

export type PortalCommandsDeps = Readonly<{
  pairs: Pick<PortalsService, 'create' | 'update' | 'setHidden' | 'delete'>;
  crossing: Pick<PortalCrossingService, 'cross'>;
  /** The crossing bucket (`PORTAL_CROSS_RATE`), drained besides the board's. */
  crossRate: CommandRateGuard;
  /** The answers given: a command sent twice has one effect (a crossing would bring them back). */
  answered: AnsweredActions<CommandOk>;
}>;

export type PortalBinders = Readonly<{ bind: BindCommand; queue: CampaignCommandQueue }>;

type PortalCommand = CampaignCommand & Readonly<{ actionId: string }>;

/** The portal commands of one connection: the master's writes on a pair and the crossing of whoever
 *  may move the tokens. Each waits for the table's queue and answers a repeated `actionId` with the
 *  first answer.
 *
 *  Example: `bindPortalCommands(socket, { bind, queue }, { pairs, crossing, crossRate, answered })` */
export function bindPortalCommands(
  socket: RealtimeSocket,
  { bind, queue }: PortalBinders,
  { pairs, crossing, crossRate, answered }: PortalCommandsDeps,
): void {
  const queued =
    <C extends PortalCommand>(event: string, run: Handler<C, CommandOk>): Handler<C, CommandOk> =>
    (userId, command) => {
      const { campaignId, actionId } = command;
      const action = { userId, campaignId, event, actionId };
      return queue.run(campaignId, () => answered.once(action, () => run(userId, command)));
    };
  const write = <C extends PortalCommand>(
    event: string,
    schema: z.ZodType<C>,
    run: Handler<C, CommandOk>,
  ) => bind(schema, queued(event, run));

  socket.on(
    'portal:create',
    write('portal:create', createPortalCommandDto, async (userId, command) => {
      const { version, createdIds } = await pairs.create(userId, command.campaignId, command);
      return { ok: true, version, createdIds };
    }),
  );
  socket.on(
    'portal:update',
    write('portal:update', updatePortalCommandDto, (userId, command) =>
      versionOf(pairs.update(userId, command.campaignId, command)),
    ),
  );
  socket.on(
    'portal:setHidden',
    write('portal:setHidden', setPortalHiddenCommandDto, (userId, command) =>
      versionOf(pairs.setHidden(userId, command.campaignId, command)),
    ),
  );
  socket.on(
    'portal:delete',
    write('portal:delete', deletePortalCommandDto, (userId, command) =>
      versionOf(pairs.delete(userId, command.campaignId, command)),
    ),
  );
  const cross = queued<z.infer<typeof crossPortalCommandDto>>('portal:cross', (userId, command) =>
    versionOf(crossing.cross(userId, command.campaignId, command)),
  );
  socket.on(
    'portal:cross',
    // The crossing bucket before the table's queue: a burst waiting in line must not refill it.
    bind(crossPortalCommandDto, async (userId, command) => {
      crossRate.admit(socket);
      return cross(userId, command);
    }),
  );
}
