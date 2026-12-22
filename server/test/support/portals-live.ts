import type { BoardCommandAckDto, PortalContentDto, PortalDto } from '@lorkarium/contracts';
import { expect } from 'vitest';
import { createdTokenOf, tokenCommandFor } from './token-table';
import { envelope, send, synced } from './live-table';
import { towerStairs } from './portals-factories';
import { recordEventsOf, type RealtimeClient } from './realtime-client';
import type { Table } from './tables';

/** The ack of a refused command, by its code; `message` when the public text matters.
 *
 *  Example: `expect(ack).toEqual(refusal('PORTAL_NOT_FOUND'))` */
export function refusal(code: string, message?: string): object {
  const error = message === undefined ? { code } : { code, message };
  return { ok: false, error: expect.objectContaining(error) };
}

/** The pair a master sends through `portal:create`, and the id it was given.
 *
 *  Example: `const stairsId = await portalOn(ana, live.vharn, { hidden: true })` */
export async function portalOn(
  master: RealtimeClient,
  table: Table,
  {
    portal = towerStairs(),
    hidden = false,
  }: Partial<Readonly<{ portal: PortalContentDto; hidden: boolean }>> = {},
): Promise<string> {
  const ack = await send(master, 'portal:create', { ...envelope(table.id), portal, hidden });
  const id = ack.ok ? ack.createdIds?.[0] : undefined;
  if (!id) throw new Error(`expected the id of the created portal, got ${JSON.stringify(ack)}`);
  return id;
}

/** A 1×1 token of `controllerId` at (3, 4), on the end A of the tower stairs, or where
 *  `overrides` puts it.
 *
 *  Example: `const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id)` */
export async function tokenOnStairs(
  master: RealtimeClient,
  table: Table,
  controllerId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const events = recordEventsOf(master);
  const command = tokenCommandFor(table, controllerId, { bars: [], ...overrides });
  const ack = await send(master, 'token:create', command);
  if (!ack.ok) throw new Error(`token:create refused with ${ack.error.code}`);
  return (await createdTokenOf(events)).id;
}

/** Sends `portal:cross`; `overrides` sets the scene or repeats an `actionId`. */
export function cross(
  client: RealtimeClient,
  table: Table,
  portalId: string,
  tokenIds: readonly string[],
  overrides: object = {},
): Promise<BoardCommandAckDto> {
  return send(client, 'portal:cross', {
    ...envelope(table.id),
    portalId,
    tokenIds,
    ...overrides,
  });
}

/** The pairs `client` gets in the `board:sync` of `table`. */
export async function portalsSeen(client: RealtimeClient, table: Table): Promise<PortalDto[]> {
  return (await synced(client, table)).portals;
}

/** The cell each token of `tokenIds` stands on, as `client` sees it.
 *
 *  Example: `expect(await cellsOf(bia, live.vharn, [lyraId])).toEqual([[12, 8]])` */
export async function cellsOf(
  client: RealtimeClient,
  table: Table,
  tokenIds: readonly string[],
): Promise<Array<[number, number] | undefined>> {
  const { tokens } = await synced(client, table);
  return tokenIds.map((wanted) => {
    const token = tokens.find(({ id }) => id === wanted);
    return token && [token.col, token.row];
  });
}
