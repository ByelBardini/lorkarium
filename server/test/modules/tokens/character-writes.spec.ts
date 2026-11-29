import { describe, expect, it } from 'vitest';
import { TokenAppearanceService } from '../../../src/modules/tokens/token-appearance.service';
import { TokenFormService } from '../../../src/modules/tokens/token-form.service';
import {
  publishCharactersChange,
  restyleCharacters,
  updateLinkedToken,
} from '../../../src/modules/tokens/character-writes';
import { LYRA_PORTRAIT_ID, lyraPortraitPo } from '../../support/assets-factories';
import { ClockFake } from '../../support/auth-fakes';
import { BIA_ID, CAIO_ID, QUELM_ID, VHARN_ID } from '../../support/campaigns-factories';
import {
  CharacterTableFake,
  ESTRADA_LYRA_ID,
  NOW,
  VHARN_TORRE_ID,
  linkedLyraRow,
  lyraCharacterRow,
} from '../../support/character-fakes';
import { CharacterPublisherFake } from '../../support/characters-fakes';
import { LYRA_CHARACTER_ID } from '../../support/characters-factories';
import {
  LYRA_WOLF_FORM_ID,
  WOLF_IMAGE_ID,
  elfForm,
  lyraForms,
  ravenForm,
  wolfForm,
} from '../../support/tokens-factories';

const VIGOR = {
  ...{ label: 'Vigor', current: 9, max: 9, color: 'moss' as const },
  ...{ visibility: 'everyone' as const, display: 'number' as const },
};

// Her face, high on a full-body portrait, as the three columns and as the wire.
const FACE_COLUMNS = { framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' };
const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };

// The daos of one run of the table's transaction, as a service gets them.
async function daosOf(table: CharacterTableFake) {
  return table.transaction.run(async (daos) => daos);
}

describe('updateLinkedToken', () => {
  it('writes the identity, bars and controllers on the character and the rest on the token', async () => {
    const table = new CharacterTableFake();
    table.tokens.rows.push(linkedLyraRow());
    const fields = {
      name: 'Lyra Vento',
      initials: 'LV',
      side: 'ally',
      width: 2,
      height: 2,
    } as const;
    const forms = lyraForms().map(({ id, name, imageAssetId, width, height, frame, ...rest }) => ({
      ...{ id, name, imageAssetId, width, height, frame, phases: [] },
      ...{ framingX: rest.framingX, framingY: rest.framingY, framingZoom: rest.framingZoom },
    }));
    const update = {
      fields: { ...fields, flipX: true },
      bars: [VIGOR],
      controllerIds: [CAIO_ID],
      forms,
    };

    await updateLinkedToken(await daosOf(table), linkedLyraRow(), lyraCharacterRow(), update);

    const [lyra] = table.characters.rows;
    expect(lyra?.character).toMatchObject({ name: 'Lyra Vento', initials: 'LV', width: 1 });
    expect(lyra?.bars.map(({ label }) => label)).toEqual(['Vigor']);
    expect(lyra?.controllerIds).toEqual([CAIO_ID]);
    const own = table.tokens.rowOf(ESTRADA_LYRA_ID);
    expect(own.token).toMatchObject({ name: 'Lyra', width: 2, height: 2, flipX: true });
    expect(lyra?.forms).toHaveLength(3);
    expect(own.forms).toEqual([]);
  });
});

describe('updateLinkedToken with a framing', () => {
  it('the framing of the round frame goes to the character, like the frame, and not to the token', async () => {
    const table = new CharacterTableFake();
    table.tokens.rows.push(linkedLyraRow());
    const identity = { name: 'Lyra', initials: 'LY', side: 'ally', width: 1, height: 1 } as const;
    const fields = { ...identity, frame: 'round', ...FACE_COLUMNS, flipX: true } as const;

    await updateLinkedToken(await daosOf(table), linkedLyraRow(), lyraCharacterRow(), {
      fields,
      bars: [VIGOR],
      controllerIds: [BIA_ID],
    });

    expect(table.characters.rows[0]?.character).toMatchObject({ frame: 'round', ...FACE_COLUMNS });
    const own = table.tokens.rowOf(ESTRADA_LYRA_ID).token;
    expect(own).toMatchObject({ framingX: null, framingY: null, framingZoom: null, flipX: true });
  });
});

describe('restyleCharacters', () => {
  it('writes the look on each listed character once and returns them as saved', async () => {
    const table = new CharacterTableFake();

    const changed = await restyleCharacters(
      await daosOf(table),
      VHARN_ID,
      [LYRA_CHARACTER_ID, LYRA_CHARACTER_ID],
      { defeated: true },
    );

    expect(changed.map(({ character }) => character.defeated)).toEqual([true]);
    expect(table.journal.filter((entry) => entry === 'update')).toHaveLength(1);
  });

  it('nothing listed writes and reads nothing', async () => {
    const table = new CharacterTableFake();

    expect(await restyleCharacters(await daosOf(table), VHARN_ID, [], { defeated: true })).toEqual(
      [],
    );
    expect(table.journal).toEqual(['commit']);
  });

  it('a character of Vharn is not returned to a restyle addressed to Quelm', async () => {
    const table = new CharacterTableFake();

    const changed = await restyleCharacters(await daosOf(table), QUELM_ID, [LYRA_CHARACTER_ID], {
      frame: 'round',
    });

    expect(changed).toEqual([]);
  });
});

describe('the framing of a linked token, through the services', () => {
  const lyraOf = (table: CharacterTableFake) => table.characters.rows[0];

  function appearanceOf(table: CharacterTableFake): TokenAppearanceService {
    const { members, publisher, characterPublisher, clock } = table;
    return new TokenAppearanceService({
      members,
      transaction: table.transaction.run,
      ...{ publisher, characterPublisher, clock },
    });
  }

  function linkedTable(character = lyraCharacterRow()): CharacterTableFake {
    const table = new CharacterTableFake();
    table.tokens.rows.push(linkedLyraRow());
    table.characters.rows[0] = character;
    table.assets.rows.push(lyraPortraitPo());
    return table;
  }

  it('Bia frames the face of the linked Lyra: one character:changed with it, no grid restyle', async () => {
    const table = linkedTable();

    await appearanceOf(table).restyleMany(BIA_ID, VHARN_ID, {
      sceneId: VHARN_TORRE_ID,
      tokenIds: [ESTRADA_LYRA_ID],
      style: { frame: 'round', framing: FACE },
    });

    expect(lyraOf(table)?.character).toMatchObject({ frame: 'round', ...FACE_COLUMNS });
    expect(table.tokens.rowOf(ESTRADA_LYRA_ID).token.framingX).toBeNull();
    const [change] = table.characterPublisher.changes;
    expect(change?.characters.map(({ privileged }) => privileged.framing)).toEqual([FACE]);
    expect(change?.characters.map(({ others }) => others.framing)).toEqual([FACE]);
    expect(table.publisher.tokensRestylings).toEqual([]);
  });

  it('a new portrait for the linked Lyra without a framing recenters her character', async () => {
    const framed = lyraCharacterRow();
    const table = linkedTable({
      ...framed,
      character: { ...framed.character, imageAssetId: WOLF_IMAGE_ID, ...FACE_COLUMNS },
    });

    await appearanceOf(table).restyleMany(BIA_ID, VHARN_ID, {
      sceneId: VHARN_TORRE_ID,
      tokenIds: [ESTRADA_LYRA_ID],
      style: { imageAssetId: LYRA_PORTRAIT_ID },
    });

    expect(lyraOf(table)?.character).toMatchObject({
      imageAssetId: LYRA_PORTRAIT_ID,
      ...{ framingX: null, framingY: null, framingZoom: null },
    });
    const [change] = table.characterPublisher.changes;
    expect(change?.characters.map(({ privileged }) => privileged.framing)).toEqual([null]);
  });

  it('the linked Lyra turning into the framed wolf takes its framing to her character', async () => {
    const table = linkedTable();
    const wolf = wolfForm(FACE_COLUMNS);
    const lyra = lyraOf(table);
    if (lyra) table.characters.rows[0] = { ...lyra, forms: [elfForm(), wolf, ravenForm()] };
    const { members, publisher, characterPublisher, clock } = table;
    const forms = new TokenFormService({
      members,
      transaction: table.transaction.run,
      ...{ publisher, characterPublisher, clock },
    });

    await forms.setForm(BIA_ID, VHARN_ID, {
      sceneId: VHARN_TORRE_ID,
      tokenId: ESTRADA_LYRA_ID,
      formId: LYRA_WOLF_FORM_ID,
    });

    expect(lyraOf(table)?.character).toMatchObject({
      imageAssetId: WOLF_IMAGE_ID,
      ...FACE_COLUMNS,
    });
    const [change] = table.characterPublisher.changes;
    expect(change?.characters.map(({ privileged }) => privileged.framing)).toEqual([FACE]);
    expect(table.publisher.tokenFormChanges).toEqual([expect.objectContaining({ framing: FACE })]);
  });
});

describe('publishCharactersChange', () => {
  const outlet = () => ({ publisher: new CharacterPublisherFake(), clock: new ClockFake(NOW) });

  it('sends one character:changed with every character, in the saved version', () => {
    const { publisher, clock } = outlet();

    publishCharactersChange({ publisher, clock }, VHARN_ID, 6, [lyraCharacterRow()]);

    expect(publisher.changes).toEqual([
      expect.objectContaining({ campaignId: VHARN_ID, version: 6, at: NOW.toISOString() }),
    ]);
    expect(publisher.changes[0]?.characters.map(({ characterId }) => characterId)).toEqual([
      LYRA_CHARACTER_ID,
    ]);
  });

  it('no version saved, or no character, publishes nothing', () => {
    const { publisher, clock } = outlet();

    publishCharactersChange({ publisher, clock }, VHARN_ID, null, [lyraCharacterRow()]);
    publishCharactersChange({ publisher, clock }, VHARN_ID, 6, []);

    expect(publisher.changes).toEqual([]);
  });
});
