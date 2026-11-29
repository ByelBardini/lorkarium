import { tokenCreatedDto, type BarPhaseDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { tokenIn } from '../support/characters';
import { envelope, eventPayload, send, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(async () => {
  await setAccountPlan(live.connection.db, live.ana.id, 'lenda');
  await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
});

type Images = Readonly<{ hurt: string; rage: string }>;

async function imagesOfVharn(): Promise<Images> {
  const hurt = (await live.sendImage(live.ana, live.vharn)).id;
  const rage = (await live.sendImage(live.ana, live.vharn)).id;
  return { hurt, rage };
}

function dragonPhases({ hurt, rage }: Images): BarPhaseDto[] {
  return [
    { upTo: 75, imageAssetId: hurt },
    { upTo: 30, imageAssetId: rage },
  ];
}

// Lyra's PV is 32/45 (71%, only for her controllers): inside "up to 75%".
async function createDragon(ana: RealtimeClient, barPhases: readonly BarPhaseDto[]) {
  const created = recordEventsOf(ana);
  const ack = await send(
    ana,
    'token:create',
    tokenCommandFor(live.vharn, live.bia.id, { barPhases }),
  );
  return { ack, created };
}

describe('the bar phases of a token', () => {
  it('Ana creates the dragon with 2 phases: Bia syncs the list, Caio only the image of the phase', async () => {
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);
    const bia = await live.atTable(live.bia, live.vharn);
    const caio = await live.atTable(live.caio, live.vharn);
    const { created } = await createDragon(ana, dragonPhases(images));
    const dragonId = (await createdTokenOf(created)).id;

    const ofBia = tokenIn(await synced(bia, live.vharn), dragonId);
    const ofCaio = tokenIn(await synced(caio, live.vharn), dragonId);

    expect(ofBia.barPhases).toEqual(dragonPhases(images));
    expect(ofBia.phaseImageAssetId).toBe(images.hurt);
    expect(ofCaio.barPhases).toEqual([]);
    expect(ofCaio.bars.map(({ label }) => label)).toEqual(['Inspiração']);
    expect(ofCaio.phaseImageAssetId).toBe(images.hurt);
  });

  it('Caio hears token:created with the image and without the thresholds', async () => {
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);
    const caio = await live.atTable(live.caio, live.vharn);
    const heard = recordEventsOf(caio);

    await createDragon(ana, dragonPhases(images));

    const event = tokenCreatedDto.parse(await eventPayload(heard, 'token:created'));
    expect(event.token.barPhases).toEqual([]);
    expect(event.token.phaseImageAssetId).toBe(images.hurt);
  });

  it('a phase with an image of Quelm is ASSET_NOT_FOUND and nothing is created', async () => {
    const quelmImage = (await live.sendImage(live.caio, live.quelm)).id;
    const ana = await live.atTable(live.ana, live.vharn);

    const { ack } = await createDragon(ana, [{ upTo: 50, imageAssetId: quelmImage }]);

    expect(ack).toMatchObject({ ok: false, error: { code: 'ASSET_NOT_FOUND' } });
    expect((await synced(ana, live.vharn)).tokens).toEqual([]);
  });

  it('a Grátis table refuses a phase with the plan of the refusal', async () => {
    await setAccountPlan(live.connection.db, live.ana.id, 'free');
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);

    const pv = { label: 'PV', current: 32, max: 45, color: 'ember', visibility: 'controllers' };
    const barPhases = [{ upTo: 50, imageAssetId: images.hurt }];
    const command = tokenCommandFor(live.vharn, live.bia.id, { bars: [pv], barPhases });

    const ack = await send(ana, 'token:create', command);

    expect(ack).toMatchObject({
      ok: false,
      error: { code: 'PLAN_LIMIT', planLimit: { resource: 'tokenBarPhases', limit: 0 } },
    });
  });

  it('an edit without barPhases keeps them; an edit with [] clears them', async () => {
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);
    const { created } = await createDragon(ana, dragonPhases(images));
    const dragonId = (await createdTokenOf(created)).id;
    const edit = {
      ...tokenCommandFor(live.vharn, live.bia.id),
      ...envelope(live.vharn.id),
      tokenId: dragonId,
    };
    delete (edit as { col?: number }).col;
    delete (edit as { row?: number }).row;

    await send(ana, 'token:update', edit);
    expect(tokenIn(await synced(ana, live.vharn), dragonId).barPhases).toHaveLength(2);

    await send(ana, 'token:update', { ...edit, ...envelope(live.vharn.id), barPhases: [] });
    const cleared = tokenIn(await synced(ana, live.vharn), dragonId);
    expect(cleared.barPhases).toEqual([]);
    expect(cleared.phaseImageAssetId).toBeNull();
  });

  it('a create carrying a forged userId gets INVALID_BODY', async () => {
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);
    const command = tokenCommandFor(live.vharn, live.bia.id, {
      barPhases: dragonPhases(images),
      userId: live.bia.id,
    });

    expect(await send(ana, 'token:create', command)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_BODY' },
    });
  });

  it('Caio at Quelm reads nothing of the dragon of Vharn', async () => {
    const images = await imagesOfVharn();
    const ana = await live.atTable(live.ana, live.vharn);
    await createDragon(ana, dragonPhases(images));
    const caioAtQuelm = await live.atTable(live.caio, live.quelm);

    expect((await synced(caioAtQuelm, live.quelm)).tokens).toEqual([]);
  });
});
