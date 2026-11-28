import { characterChangedEventDto, type BarPhaseDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { gridState, linkToPlayerCharacter, tokenIn } from '../support/characters';
import { gridAck, newGrid, setGridVisibility } from '../support/grids';
import { envelope, eventPayload, send, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(async () => {
  await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
  await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
});

async function newToken(ana: RealtimeClient, sceneId?: string): Promise<string> {
  const events = recordEventsOf(ana);
  const inGrid = sceneId === undefined ? {} : { sceneId };
  await send(ana, 'token:create', { ...tokenCommandFor(live.vharn, live.bia.id), ...inGrid });
  return (await createdTokenOf(events)).id;
}

function editOf(tokenId: string, extra: object): object {
  const edit: Record<string, unknown> = {
    ...tokenCommandFor(live.vharn, live.bia.id),
    ...envelope(live.vharn.id),
    tokenId,
    ...extra,
  };
  delete edit.col;
  delete edit.row;
  return edit;
}

// Lyra of Bia on the Salão and on the public Estrada, both wearing her character.
async function lyraOnTwoGrids() {
  const ana = await live.atTable(live.ana, live.vharn);
  const caio = await live.atTable(live.caio, live.vharn);
  const estrada = await newGrid(live, live.ana, live.vharn, 'Estrada');
  await setGridVisibility(live, live.ana, live.vharn, estrada, 'public');
  for (const client of [ana, caio]) await gridAck(client, 'scene:watch', live.vharn, estrada);
  const salaoLyra = await newToken(ana);
  const estradaLyra = await newToken(ana, estrada);
  const link = { memberId: live.bia.id };
  await linkToPlayerCharacter(live, ana, live.vharn, { ...link, tokenId: salaoLyra });
  await linkToPlayerCharacter(live, ana, live.vharn, {
    ...link,
    tokenId: estradaLyra,
    sceneId: estrada,
  });
  const hurt = (await live.sendImage(live.ana, live.vharn)).id;
  const phases: BarPhaseDto[] = [{ upTo: 75, imageAssetId: hurt }];
  return { ana, caio, estrada, salaoLyra, estradaLyra, hurt, phases };
}

describe('the bar phases of a character', () => {
  it('saved on the Salão, the Lyra of the Estrada follows them too', async () => {
    const table = await lyraOnTwoGrids();

    await send(table.ana, 'token:update', editOf(table.salaoLyra, { barPhases: table.phases }));

    const onEstrada = tokenIn(
      await gridState(table.ana, live.vharn, table.estrada),
      table.estradaLyra,
    );
    expect(onEstrada.barPhases).toEqual(table.phases);
    expect(onEstrada.phaseImageAssetId).toBe(table.hurt);
  });

  it('character:changed tells Caio each token image and none of the thresholds', async () => {
    const table = await lyraOnTwoGrids();
    const heard = recordEventsOf(table.caio);

    await send(table.ana, 'token:update', editOf(table.salaoLyra, { barPhases: table.phases }));

    const event = characterChangedEventDto.parse(await eventPayload(heard, 'character:changed'));
    const [lyra] = event.characters;
    expect(lyra?.barPhases).toEqual([]);
    const images = [...(lyra?.tokenPhaseImages ?? [])].sort((a, b) =>
      a.tokenId.localeCompare(b.tokenId),
    );
    const expected = [table.salaoLyra, table.estradaLyra]
      .sort()
      .map((tokenId) => ({ tokenId, activeFormId: null, phaseImageAssetId: table.hurt }));
    expect(images).toEqual(expected);
  });

  it('unlinking leaves the token with a copy of the phases; the character keeps them', async () => {
    const table = await lyraOnTwoGrids();
    await send(table.ana, 'token:update', editOf(table.salaoLyra, { barPhases: table.phases }));

    await send(table.ana, 'token:unlinkFromCharacter', {
      ...envelope(live.vharn.id),
      tokenId: table.salaoLyra,
    });

    expect(tokenIn(await synced(table.ana, live.vharn), table.salaoLyra).barPhases).toEqual(
      table.phases,
    );
    const onEstrada = tokenIn(
      await gridState(table.ana, live.vharn, table.estrada),
      table.estradaLyra,
    );
    expect(onEstrada.barPhases).toEqual(table.phases);
  });

  it('linking a free token with phases to a character without them hands them over', async () => {
    const table = await lyraOnTwoGrids();
    const free = await newToken(table.ana);
    await send(table.ana, 'token:update', editOf(free, { barPhases: table.phases }));
    await send(table.ana, 'token:unlinkFromCharacter', {
      ...envelope(live.vharn.id),
      tokenId: table.salaoLyra,
    });
    await send(table.ana, 'token:delete', { ...envelope(live.vharn.id), tokenId: table.salaoLyra });

    await linkToPlayerCharacter(live, table.ana, live.vharn, {
      memberId: live.bia.id,
      tokenId: free,
    });

    const onEstrada = tokenIn(
      await gridState(table.ana, live.vharn, table.estrada),
      table.estradaLyra,
    );
    expect(onEstrada.barPhases).toEqual(table.phases);
  });
});
