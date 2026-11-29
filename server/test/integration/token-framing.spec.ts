import { tokensRestyledDto } from '@lorkarium/contracts';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { ScenesDao } from '../../src/modules/scenes/scenes.dao';
import { TokensDao } from '../../src/modules/tokens/tokens.dao';
import { tokens } from '../../src/modules/tokens/tokens.po';
import { setAccountPlan } from '../support/account-plans';
import { envelope, eventPayload, send, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };
const FACE_COLUMNS = { framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' };

describe('the framing of a round frame over Socket.IO and Postgres', () => {
  const live = useTokenTable();
  // Not about plans: the owners of Vharn and Quelm, born free, keep no ceiling of plan.
  beforeEach(async () => {
    await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
    await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
  });

  async function lyraOfBia(master: RealtimeClient): Promise<string> {
    const events = recordEventsOf(master);
    await send(master, 'token:create', tokenCommandFor(live.vharn, live.bia.id));
    return (await createdTokenOf(events)).id;
  }

  function restyle(campaignId: string, tokenId: string, style: object): object {
    return { ...envelope(campaignId), tokenIds: [tokenId], style };
  }

  async function storedLyra(tokenId: string) {
    const [row] = await live.connection.db.select().from(tokens).where(eq(tokens.id, tokenId));
    return row;
  }

  it('Ana applying a round frame with a framing: the board:sync gives the same framing back', async () => {
    const master = await live.atTable(live.ana, live.vharn);
    const lyraId = await lyraOfBia(master);
    const style = { frame: 'round', framing: FACE };

    const ack = await send(master, 'token:restyleMany', restyle(live.vharn.id, lyraId, style));

    expect(ack).toEqual({ ok: true, version: 2 });
    const state = await synced(await live.atTable(live.caio, live.vharn), live.vharn);
    expect(state.tokens[0]).toMatchObject({ frame: 'round', framing: FACE });
  });

  it('Bia, who controls Lyra, frames her too and Caio hears the framing', async () => {
    const lyraId = await lyraOfBia(await live.atTable(live.ana, live.vharn));
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);
    const style = { frame: 'round', framing: FACE };

    const ack = await send(bia, 'token:restyleMany', restyle(live.vharn.id, lyraId, style));

    expect(ack).toEqual({ ok: true, version: 2 });
    const event = tokensRestyledDto.parse(await eventPayload(caioEvents, 'token:restyledMany'));
    expect(event.style).toEqual({ frame: 'round', framing: FACE });
  });

  // Regression: live clients saw y 0.40123… and a reload 0.4012 (e2e of phase 8, 2026-11-29).
  it('a framing past the columns reaches Caio exactly as the next board:sync gives it', async () => {
    const lyraId = await lyraOfBia(await live.atTable(live.ana, live.vharn));
    const caio = await live.atTable(live.caio, live.vharn);
    const caioEvents = recordEventsOf(caio);
    const bia = await live.atTable(live.bia, live.vharn);
    const style = { frame: 'round', framing: { x: 0.40123, y: 0.40123, zoom: 1.234 } };

    await send(bia, 'token:restyleMany', restyle(live.vharn.id, lyraId, style));

    const event = tokensRestyledDto.parse(await eventPayload(caioEvents, 'token:restyledMany'));
    const state = await synced(caio, live.vharn);
    expect(event.style.framing).toEqual({ x: 0.4012, y: 0.4012, zoom: 1.23 });
    expect(state.tokens[0]?.framing).toEqual(event.style.framing);
  });

  it('a new image without a framing recenters Lyra on Postgres and in the event', async () => {
    const master = await live.atTable(live.ana, live.vharn);
    const lyraId = await lyraOfBia(master);
    const framed = { frame: 'round', framing: FACE };
    await send(master, 'token:restyleMany', restyle(live.vharn.id, lyraId, framed));
    const image = await live.sendImage(live.ana, live.vharn);
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));

    const swap = restyle(live.vharn.id, lyraId, { imageAssetId: image.id });
    await send(master, 'token:restyleMany', swap);

    const event = tokensRestyledDto.parse(await eventPayload(caioEvents, 'token:restyledMany'));
    expect(event.style).toEqual({ imageAssetId: image.id, framing: null });
    expect(await storedLyra(lyraId)).toMatchObject({
      imageAssetId: image.id,
      framingX: null,
      framingY: null,
      framingZoom: null,
    });
  });

  it('Duda, a spectator, framing Lyra gets FORBIDDEN and Lyra stays centered', async () => {
    const lyraId = await lyraOfBia(await live.atTable(live.ana, live.vharn));
    const duda = await live.signUp('Duda');
    await live.joinAsSpectator(duda, live.vharn);
    const spectator = await live.atTable(duda, live.vharn);

    const style = { frame: 'round', framing: FACE };
    const ack = await send(spectator, 'token:restyleMany', restyle(live.vharn.id, lyraId, style));

    expect(ack).toEqual({ ok: false, error: expect.objectContaining({ code: 'FORBIDDEN' }) });
    expect(await storedLyra(lyraId)).toMatchObject({ framingX: null, frame: 'square' });
  });

  it('a token of Quelm restyled from Vharn is TOKEN_NOT_FOUND and nothing changes in Quelm', async () => {
    const caioAtQuelm = await live.atTable(live.caio, live.quelm);
    const quelmEvents = recordEventsOf(caioAtQuelm);
    await send(caioAtQuelm, 'token:create', tokenCommandFor(live.quelm, live.caio.id));
    const quelmTokenId = (await createdTokenOf(quelmEvents)).id;
    const master = await live.atTable(live.ana, live.vharn);

    const style = { frame: 'round', framing: FACE };
    const ack = await send(
      master,
      'token:restyleMany',
      restyle(live.vharn.id, quelmTokenId, style),
    );

    expect(ack).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'TOKEN_NOT_FOUND' }),
    });
    expect(await storedLyra(quelmTokenId)).toMatchObject({ framingX: null, frame: 'square' });
  });

  it('duplicating the scene (copyScene) carries the framing to the copy', async () => {
    const master = await live.atTable(live.ana, live.vharn);
    const lyraId = await lyraOfBia(master);
    const style = { frame: 'round', framing: FACE };
    await send(master, 'token:restyleMany', restyle(live.vharn.id, lyraId, style));
    const sceneId = (await storedLyra(lyraId))?.sceneId ?? '';
    const db = live.connection.db;
    const copySceneId = (await new ScenesDao(db).insert({ campaignId: live.vharn.id })).id;

    const ids = await new TokensDao(db).copyScene(sceneId, copySceneId);

    expect(await storedLyra(ids.get(lyraId) ?? '')).toMatchObject(FACE_COLUMNS);
  });
});
