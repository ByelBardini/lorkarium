import { characterChangedEventDto, type TokenDto } from '@lorkarium/contracts';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { characters } from '../../src/modules/characters/characters.po';
import { setAccountPlan } from '../support/account-plans';
import { gridState, linkToPlayerCharacter, tokenIn } from '../support/characters';
import { gridAck, newGrid, setGridVisibility } from '../support/grids';
import { envelope, eventPayload, send, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { characterOfUser } from '../support/table-characters';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };
const FACE_COLUMNS = { framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' };
const FRAMED = { frame: 'round', framing: FACE };

describe('the framing of a linked token lives on its character', () => {
  const live = useTokenTable();
  // Not about plans: the owners of Vharn and Quelm, born free, keep no ceiling of plan.
  beforeEach(async () => {
    await setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono');
    await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
  });

  async function createdOn(master: RealtimeClient, sceneId?: string): Promise<string> {
    const events = recordEventsOf(master);
    const command = { ...tokenCommandFor(live.vharn, live.bia.id), ...(sceneId && { sceneId }) };
    await send(master, 'token:create', command);
    return (await createdTokenOf(events)).id;
  }

  // Lyra of Bia on the Salão and on the public Estrada, both wearing Bia's character.
  async function lyraOnTwoGrids() {
    const ana = await live.atTable(live.ana, live.vharn);
    const salao = await createdOn(ana);
    await linkToPlayerCharacter(live, ana, live.vharn, { tokenId: salao, memberId: live.bia.id });
    const estrada = await newGrid(live, live.ana, live.vharn, 'Estrada');
    await setGridVisibility(live, live.ana, live.vharn, estrada, 'public');
    await gridAck(ana, 'scene:watch', live.vharn, estrada);
    const onEstrada = await createdOn(ana, estrada);
    const link = { sceneId: estrada, tokenId: onEstrada, memberId: live.bia.id };
    await linkToPlayerCharacter(live, ana, live.vharn, link);
    const character = await characterOfUser(live, live.vharn, live.bia);
    return { ana, salao, estrada, onEstrada, characterId: character.character.id };
  }

  async function storedCharacter(characterId: string) {
    const [row] = await live.connection.db
      .select()
      .from(characters)
      .where(eq(characters.id, characterId));
    return row;
  }

  // The "Salvar" of the token editor on the Salão: what it shows, with the forms given.
  function editorSave(shown: TokenDto, forms: readonly object[]): object {
    const bars = shown.bars.map(({ label, current, max, color, visibility, display }) => ({
      ...{ label, current, max, color, visibility, display },
    }));
    const { name, initials, side, width, height, controllerIds } = shown;
    const fields = { name, initials, side, width, height, controllerIds, bars, forms };
    return { ...envelope(live.vharn.id), tokenId: shown.id, ...fields };
  }

  function restyle(campaignId: string, tokenId: string): object {
    return { ...envelope(campaignId), tokenIds: [tokenId], style: FRAMED };
  }

  it('Bia frames Lyra on the Salão: the Lyra of the Estrada shows the same framing', async () => {
    const { salao, estrada, onEstrada, characterId } = await lyraOnTwoGrids();
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);

    const ack = await send(bia, 'token:restyleMany', restyle(live.vharn.id, salao));

    expect(ack).toMatchObject({ ok: true });
    const heard = characterChangedEventDto.parse(
      await eventPayload(caioEvents, 'character:changed'),
    );
    expect(heard.characters.map(({ framing }) => framing)).toEqual([FACE]);
    expect(await storedCharacter(characterId)).toMatchObject({ frame: 'round', ...FACE_COLUMNS });
    const ana = await live.atTable(live.ana, live.vharn);
    expect(tokenIn(await synced(ana, live.vharn), salao)).toMatchObject(FRAMED);
    expect(tokenIn(await gridState(ana, live.vharn, estrada), onEstrada)).toMatchObject(FRAMED);
  });

  // Regression: the event carried the framing as sent, not as saved (e2e of phase 8, 2026-11-29).
  it('a framing past the columns reaches Caio in character:changed exactly as the Estrada syncs it', async () => {
    const { salao, estrada, onEstrada } = await lyraOnTwoGrids();
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);
    const style = { frame: 'round', framing: { x: 0.40123, y: 0.40123, zoom: 1.234 } };

    await send(bia, 'token:restyleMany', { ...envelope(live.vharn.id), tokenIds: [salao], style });

    const heard = characterChangedEventDto.parse(
      await eventPayload(caioEvents, 'character:changed'),
    );
    const kept = { x: 0.4012, y: 0.4012, zoom: 1.23 };
    expect(heard.characters.map(({ framing }) => framing)).toEqual([kept]);
    const ana = await live.atTable(live.ana, live.vharn);
    expect(tokenIn(await gridState(ana, live.vharn, estrada), onEstrada).framing).toEqual(kept);
  });

  it('Ana reframes the kept wolf form of Lyra in the editor: the Estrada shows the new framing', async () => {
    const { ana, salao, estrada, onEstrada } = await lyraOnTwoGrids();
    const wolf = { name: 'Lobo', imageAssetId: null, width: 1, height: 1, frame: 'round' };
    const first = { id: crypto.randomUUID(), ...wolf, framing: FACE, phases: [] };
    await send(
      ana,
      'token:update',
      editorSave(tokenIn(await synced(ana, live.vharn), salao), [first]),
    );
    const [kept] = tokenIn(await synced(ana, live.vharn), salao).forms;
    const snout = { x: 0.4, y: 0.6, zoom: 1.5 };

    const reframed = { ...kept, framing: snout };
    const shown = tokenIn(await synced(ana, live.vharn), salao);
    const ack = await send(ana, 'token:update', editorSave(shown, [reframed]));

    expect(ack).toMatchObject({ ok: true });
    const onTheRoad = tokenIn(await gridState(ana, live.vharn, estrada), onEstrada);
    expect(onTheRoad.forms.map(({ id, framing }) => ({ id, framing }))).toEqual([
      { id: kept?.id, framing: snout },
    ]);
  });

  it('Caio, master of Quelm, restyling the Lyra of Vharn from Quelm is refused and her character stays centered', async () => {
    const { salao, characterId } = await lyraOnTwoGrids();
    const caioAtQuelm = await live.atTable(live.caio, live.quelm);

    const ack = await send(caioAtQuelm, 'token:restyleMany', restyle(live.quelm.id, salao));

    expect(ack).toEqual({ ok: false, error: expect.objectContaining({ code: 'TOKEN_NOT_FOUND' }) });
    expect(await storedCharacter(characterId)).toMatchObject({
      frame: 'square',
      ...{ framingX: null, framingY: null, framingZoom: null },
    });
  });
});
