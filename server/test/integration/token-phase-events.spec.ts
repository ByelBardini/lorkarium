import {
  characterChangedEventDto,
  tokenPhaseImagesChangedDto,
  tokenUpdatedDto,
  type BarPhaseDto,
  type TokenDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { linkToPlayerCharacter, tokenIn } from '../support/characters';
import { envelope, eventPayload, send, silence, synced } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(async () => {
  await setAccountPlan(live.connection.db, live.ana.id, 'lenda');
  await setAccountPlan(live.connection.db, live.caio.id, 'amigo_do_dono');
});

type Images = Readonly<{ hurt: string; rage: string; wolfHurt: string }>;

// The dragon: PV 32/45 (71%, only for its controllers) under "up to 75%" (hurt) and "up to 30%"
// (rage); its forms are its base (the Dragão, which follows those), the Lobo, with "up to 90%" (wolf hurt), and the Corvo, with none.
async function dragonTable() {
  const ana = await live.atTable(live.ana, live.vharn);
  const bia = await live.atTable(live.bia, live.vharn);
  const caio = await live.atTable(live.caio, live.vharn);
  const images: Images = {
    hurt: (await live.sendImage(live.ana, live.vharn)).id,
    rage: (await live.sendImage(live.ana, live.vharn)).id,
    wolfHurt: (await live.sendImage(live.ana, live.vharn)).id,
  };
  const barPhases: BarPhaseDto[] = [
    { upTo: 75, imageAssetId: images.hurt },
    { upTo: 30, imageAssetId: images.rage },
  ];
  const created = recordEventsOf(ana);
  await send(ana, 'token:create', tokenCommandFor(live.vharn, live.bia.id, { barPhases }));
  const dragon = await createdTokenOf(created);
  const forms = [
    formOf('Dragão', []),
    formOf('Lobo', [{ upTo: 90, imageAssetId: images.wolfHurt }]),
    formOf('Corvo', []),
  ];
  const update = { ...editOf(dragon), forms };
  const ack = await send(ana, 'token:update', update);
  if (!ack.ok) throw new Error(`token:update refused with ${ack.error.code}`);
  const saved = tokenIn(await synced(ana, live.vharn), dragon.id);
  return { ana, bia, caio, images, dragon: saved };
}

function formOf(name: string, phases: BarPhaseDto[]) {
  const look = { imageAssetId: null, width: 1, height: 1, frame: 'square' as const };
  return { id: crypto.randomUUID(), name, ...look, phases };
}

function editOf(token: Pick<TokenDto, 'id'>): Record<string, unknown> {
  const edit: Record<string, unknown> = {
    ...tokenCommandFor(live.vharn, live.bia.id),
    ...envelope(live.vharn.id),
    tokenId: token.id,
  };
  delete edit.col;
  delete edit.row;
  return edit;
}

function pvOf(token: TokenDto): string {
  const pv = token.bars.find(({ position }) => position === 0);
  if (!pv) throw new Error(`${token.name} has no main bar`);
  return pv.id;
}

function formIdOf(token: TokenDto, name: string): string {
  const form = token.forms.find((each) => each.name === name);
  if (!form) throw new Error(`${token.name} has no form ${name}`);
  return form.id;
}

function adjustTo(token: TokenDto, value: number): object {
  return {
    ...envelope(live.vharn.id),
    tokenId: token.id,
    barId: pvOf(token),
    change: { op: 'set', value },
  };
}

async function phaseEventOf(client: RealtimeClient, act: () => Promise<unknown>) {
  const heard = recordEventsOf(client);
  await act();
  return tokenPhaseImagesChangedDto.parse(await eventPayload(heard, 'token:phaseImagesChanged'));
}

describe('the phase image follows the main bar', () => {
  it('Bia takes the dragon to 10 of 45: Caio, who does not see the PV, hears the rage image', async () => {
    const { bia, caio, images, dragon } = await dragonTable();
    const heard = recordEventsOf(caio);

    await send(bia, 'token:adjustBar', adjustTo(dragon, 10));

    const event = tokenUpdatedDto.parse(await eventPayload(heard, 'token:updated'));
    expect(event.token.bars.map(({ label }) => label)).toEqual(['Inspiração']);
    expect(event.token.phaseImageAssetId).toBe(images.rage);
    expect(event.token.barPhases).toEqual([]);
  });

  it('turning into the Lobo puts the dragon in the phase of the wolf, heard by Ana, Bia and Caio', async () => {
    const { ana, bia, caio, images, dragon } = await dragonTable();
    const wolfId = formIdOf(dragon, 'Lobo');
    const switchToWolf = { ...envelope(live.vharn.id), tokenId: dragon.id, formId: wolfId };
    const recorders = [ana, bia, caio].map(recordEventsOf);

    await send(bia, 'token:setForm', switchToWolf);

    for (const recorder of recorders) {
      const event = tokenPhaseImagesChangedDto.parse(
        await eventPayload(recorder, 'token:phaseImagesChanged'),
      );
      expect(event.changes).toEqual([{ tokenId: dragon.id, phaseImageAssetId: images.wolfHurt }]);
    }
    expect(tokenIn(await synced(caio, live.vharn), dragon.id).phaseImageAssetId).toBe(
      images.wolfHurt,
    );
  });

  it('the Corvo has no phases: the dragon shows the Corvo at any value', async () => {
    const { ana, caio, dragon } = await dragonTable();
    const ravenId = formIdOf(dragon, 'Corvo');

    const event = await phaseEventOf(caio, () =>
      send(ana, 'token:setForm', {
        ...envelope(live.vharn.id),
        tokenId: dragon.id,
        formId: ravenId,
      }),
    );

    expect(event.changes).toEqual([{ tokenId: dragon.id, phaseImageAssetId: null }]);
  });

  it('a new image by hand leaves the Lobo, and the dragon is back in its own phases', async () => {
    const { ana, caio, images, dragon } = await dragonTable();
    const wolfId = formIdOf(dragon, 'Lobo');
    await send(ana, 'token:setForm', {
      ...envelope(live.vharn.id),
      tokenId: dragon.id,
      formId: wolfId,
    });
    const portrait = (await live.sendImage(live.ana, live.vharn)).id;
    const restyle = {
      ...envelope(live.vharn.id),
      tokenIds: [dragon.id],
      style: { imageAssetId: portrait },
    };

    const event = await phaseEventOf(caio, () => send(ana, 'token:restyleMany', restyle));

    expect(event.changes).toEqual([{ tokenId: dragon.id, phaseImageAssetId: images.hurt }]);
  });

  it('back to the base form, the dragon follows its own phases again', async () => {
    const { ana, caio, images, dragon } = await dragonTable();
    const at = (formId: string) => ({ ...envelope(live.vharn.id), tokenId: dragon.id, formId });
    await send(ana, 'token:setForm', at(formIdOf(dragon, 'Lobo')));

    const event = await phaseEventOf(caio, () =>
      send(ana, 'token:setForm', at(formIdOf(dragon, 'Dragão'))),
    );

    expect(event.changes).toEqual([{ tokenId: dragon.id, phaseImageAssetId: images.hurt }]);
  });

  it('a move inside the same phase sends no phase event', async () => {
    const { bia, caio, dragon } = await dragonTable();
    const heard = recordEventsOf(caio);

    await send(bia, 'token:adjustBar', adjustTo(dragon, 30));
    await silence();

    expect(heard.events.map(({ name }) => name)).not.toContain('token:phaseImagesChanged');
  });

  it('a hidden dragon turning into the Lobo is not heard by Caio', async () => {
    const { ana, caio, dragon } = await dragonTable();
    await send(ana, 'token:setHiddenMany', {
      ...envelope(live.vharn.id),
      tokenIds: [dragon.id],
      hidden: true,
    });
    const heard = recordEventsOf(caio);
    const wolfId = formIdOf(dragon, 'Lobo');

    await send(ana, 'token:setForm', {
      ...envelope(live.vharn.id),
      tokenId: dragon.id,
      formId: wolfId,
    });
    await silence();

    expect(heard.events.map(({ name }) => name)).not.toContain('token:phaseImagesChanged');
  });

  it('Caio at Quelm hears nothing of the phases of Vharn', async () => {
    const { bia, dragon } = await dragonTable();
    const caioAtQuelm = await live.atTable(live.caio, live.quelm);
    const heard = recordEventsOf(caioAtQuelm);

    await send(bia, 'token:adjustBar', adjustTo(dragon, 10));
    await silence();

    expect(heard.events).toEqual([]);
  });
});

describe('the phases of a linked token', () => {
  it('Lyra linked to Bia with phases: a hit on her PV tells Caio the image in character:changed', async () => {
    const { ana, bia, caio, images, dragon } = await dragonTable();
    await linkToPlayerCharacter(live, ana, live.vharn, {
      tokenId: dragon.id,
      memberId: live.bia.id,
    });
    // Bia's character is born without bars: the edit of the linked token gives it the PV and the
    // phases (they land on the character).
    const barPhases = [
      { upTo: 75, imageAssetId: images.hurt },
      { upTo: 30, imageAssetId: images.rage },
    ];
    await send(ana, 'token:update', { ...editOf(dragon), barPhases });
    const linked = tokenIn(await synced(bia, live.vharn), dragon.id);
    const heard = recordEventsOf(caio);

    await send(bia, 'token:adjustBar', adjustTo(linked, 10));

    const event = characterChangedEventDto.parse(await eventPayload(heard, 'character:changed'));
    const [character] = event.characters;
    expect(character?.barPhases).toEqual([]);
    expect(character?.tokenPhaseImages).toEqual([
      { tokenId: dragon.id, activeFormId: null, phaseImageAssetId: images.rage },
    ]);
  });
});
