import type { TokenFormDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { TokensService, type UpdateToken } from '../../../src/modules/tokens/tokens.service';
import { SceneWallsService } from '../../../src/modules/walls/scene-walls.service';
import { LYRA_PORTRAIT_ID, lyraPortraitPo } from '../../support/assets-factories';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, VHARN_ID } from '../../support/campaigns-factories';
import {
  CharacterTableFake,
  ESTRADA_LYRA_ID,
  KAEL_ID,
  VHARN_TORRE_ID,
  kaelRow,
  linkedLyraRow,
} from '../../support/character-fakes';
import { DragGroupsFake, TableTokenRightsFake } from '../../support/tokens-fakes';
import {
  LYRA_ELF_FORM_ID,
  LYRA_ID,
  LYRA_WOLF_FORM_ID,
  WOLF_IMAGE_ID,
  elfForm,
  lyraForms,
} from '../../support/tokens-factories';

const KAEL_FORM_ID = '1e2f3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b';
const NEW_FORM_ID = '2f3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c';

// The forms as the client sends them back (no image, so no asset is needed).
function sentForms(): TokenFormDto[] {
  return lyraForms().map(({ id, name, width, height, frame }) => ({
    id,
    name,
    imageAssetId: null,
    frame,
    framing: null,
    width,
    height,
    phases: [],
  }));
}

function lyraUpdate(overrides: Partial<UpdateToken> = {}): UpdateToken {
  const fields = { name: 'Lyra', initials: 'LY', side: 'ally', width: 1, height: 1 } as const;
  return { tokenId: LYRA_ID, ...fields, controllerIds: [BIA_ID], bars: [], ...overrides };
}

describe('token:update with the forms of a token', () => {
  let table: CharacterTableFake;
  let tokens: TokensService;

  beforeEach(() => {
    table = new CharacterTableFake();
    const { members, publisher, clock } = table;
    const transaction = table.transaction.run;
    tokens = new TokensService({
      members,
      transaction,
      dragGroups: new DragGroupsFake(table.scenes, table.tokens),
      sceneWalls: new SceneWallsService(),
      publisher,
      characterPublisher: table.characterPublisher,
      clock,
      barLimit: 99_999,
      tokenLimit: 500,
      blockerLimit: 50,
      tokenRights: new TableTokenRightsFake(),
    });
    table.assets.rows.push(lyraPortraitPo());
  });

  const lyra = () => table.tokens.rowOf(LYRA_ID);

  function lyraInWolf(): void {
    const forms = lyraForms().map((form) => ({ ...form, imageAssetId: null }));
    const look = { activeFormId: LYRA_WOLF_FORM_ID, width: 2, height: 2 };
    table.tokens.store(LYRA_ID, (row) => ({ ...row, token: { ...row.token, ...look }, forms }));
  }

  it('Ana saves three forms: kept in their order, the token shows none yet', async () => {
    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ forms: sentForms() }));

    expect(lyra().forms.map(({ name, position }) => [name, position])).toEqual([
      ['Elfa', 0],
      ['Lobo atroz', 1],
      ['Corvo', 2],
    ]);
    expect(lyra().token.activeFormId).toBeNull();
    const [change] = table.publisher.tokenChanges;
    expect(change?.privileged.token.forms).toHaveLength(3);
    expect(change?.others.token.forms).toEqual([]);
  });

  it('a form with an image of another table is ASSET_NOT_FOUND before anything is saved', async () => {
    const forms = [{ ...sentForms()[1], imageAssetId: WOLF_IMAGE_ID } as TokenFormDto];

    const updating = tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ forms }));

    await expect(updating).rejects.toMatchObject({ code: 'ASSET_NOT_FOUND' });
    expect(table.journal).not.toContain('save');
    expect(lyra().forms).toEqual([]);
  });

  it('an edit that keeps the size and the shown form keeps it, with the same id', async () => {
    lyraInWolf();

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ width: 2, height: 2, forms: sentForms() }));

    expect(lyra().token.activeFormId).toBe(LYRA_WOLF_FORM_ID);
    expect(lyra().forms[1]?.id).toBe(LYRA_WOLF_FORM_ID);
  });

  it('a new size by hand leaves Lyra without a form, the forms stay', async () => {
    lyraInWolf();

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ width: 3, height: 3 }));

    expect(lyra().token.activeFormId).toBeNull();
    expect(lyra().forms).toHaveLength(3);
  });

  it('a list without the shown form leaves Lyra without one', async () => {
    lyraInWolf();
    const [elf] = sentForms();

    await tokens.update(
      ANA_ID,
      VHARN_ID,
      lyraUpdate({ width: 2, height: 2, forms: elf ? [elf] : [] }),
    );

    expect(lyra().token.activeFormId).toBeNull();
    expect(lyra().forms.map(({ id }) => id)).toEqual([LYRA_ELF_FORM_ID]);
  });

  it('a sent id of a form of another token gets a new id: it neither collides nor is taken', async () => {
    const kaelForm = elfForm({ id: KAEL_FORM_ID, tokenId: KAEL_ID, name: 'Kael' });
    table.tokens.rows.push({ ...kaelRow(), forms: [kaelForm] });
    const stolen = {
      id: KAEL_FORM_ID,
      name: 'Roubada',
      imageAssetId: null,
      width: 1,
      height: 1,
      frame: 'square' as const,
      framing: null,
      phases: [],
    };
    const fresh = { ...stolen, id: NEW_FORM_ID, name: 'Nova' };

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ forms: [stolen, fresh] }));

    const ids = lyra().forms.map(({ id }) => id);
    expect(ids).not.toContain(KAEL_FORM_ID);
    expect(ids).not.toContain(NEW_FORM_ID);
    expect(table.tokens.rowOf(KAEL_ID).forms).toEqual([kaelForm]);
  });

  it('a round form saved with a framing keeps the three columns and the controllers read it back', async () => {
    const face = { x: 0.4, y: 0.25, zoom: 1.8 };
    const forms = sentForms().map((form, index) =>
      index === 1 ? { ...form, frame: 'round' as const, framing: face } : form,
    );

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ forms }));

    expect(lyra().forms[1]).toMatchObject({
      framingX: '0.4000',
      framingY: '0.2500',
      framingZoom: '1.80',
    });
    const [change] = table.publisher.tokenChanges;
    expect(change?.privileged.token.forms[1]?.framing).toEqual(face);
  });

  it('a form whose image changed in the editor, sent without a framing, is recentered', async () => {
    const framed = { framingX: '0.4000', framingY: '0.2500', framingZoom: '1.80' };
    const stored = lyraForms().map((form) => ({ ...form, imageAssetId: null, ...framed }));
    table.tokens.store(LYRA_ID, (row) => ({ ...row, forms: stored }));
    const forms = sentForms().map((form) => ({ ...form, imageAssetId: LYRA_PORTRAIT_ID }));

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ forms }));

    expect(lyra().forms[1]).toMatchObject({ framingX: null, framingY: null, framingZoom: null });
  });

  it('a new image of the token by hand, without a framing, recenters it', async () => {
    const framed = { framingX: '0.4000', framingY: '0.2500', framingZoom: '1.80' };
    table.tokens.store(LYRA_ID, (row) => ({ ...row, token: { ...row.token, ...framed } }));

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ imageAssetId: LYRA_PORTRAIT_ID }));

    expect(lyra().token).toMatchObject({ framingX: null, framingY: null, framingZoom: null });
    expect(table.publisher.tokenChanges[0]?.privileged.token.framing).toBeNull();
  });

  it('an edit that keeps the image keeps the framing of the token', async () => {
    const framed = { framingX: '0.4000', framingY: '0.2500', framingZoom: '1.80' };
    table.tokens.store(LYRA_ID, (row) => ({ ...row, token: { ...row.token, ...framed } }));

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ name: 'Lyra Vento' }));

    expect(lyra().token).toMatchObject(framed);
  });

  describe('a token linked to a character', () => {
    beforeEach(() => {
      table.tokens.rows.push(linkedLyraRow());
    });

    const torreUpdate = (overrides: Partial<UpdateToken>) =>
      lyraUpdate({ sceneId: VHARN_TORRE_ID, tokenId: ESTRADA_LYRA_ID, ...overrides });

    // Regression: a form saved on a linked token stayed on that grid alone (2026-11-02).
    it('the forms go to the character, so every grid wears them; the token keeps none', async () => {
      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ forms: sentForms() }));

      const lyra = table.characters.rows[0];
      expect(lyra?.forms.map(({ name }) => name)).toEqual(['Elfa', 'Lobo atroz', 'Corvo']);
      expect(table.tokens.rowOf(ESTRADA_LYRA_ID).forms).toEqual([]);
    });

    it('character:changed tells the list to the controllers and hides it from the others', async () => {
      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ forms: sentForms() }));

      const [changed] = table.characterPublisher.changes.at(-1)?.characters ?? [];
      expect(changed?.privileged.forms).toHaveLength(3);
      expect(changed?.others.forms).toEqual([]);
    });

    it('an update without forms leaves the list of the character alone', async () => {
      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ forms: sentForms() }));
      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ name: 'Lyra Vento' }));

      expect(table.characters.rows[0]?.forms).toHaveLength(3);
    });

    it('the same size keeps the shown form of the token; a new size drops it', async () => {
      const shown = { activeFormId: LYRA_WOLF_FORM_ID };
      table.tokens.store(ESTRADA_LYRA_ID, (row) => ({
        ...row,
        token: { ...row.token, ...shown },
      }));
      const lyra = table.characters.rows[0];
      if (lyra) table.characters.rows[0] = { ...lyra, forms: lyraForms() };

      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ name: 'Lyra Vento' }));
      expect(table.tokens.rowOf(ESTRADA_LYRA_ID).token.activeFormId).toBe(LYRA_WOLF_FORM_ID);

      await tokens.update(ANA_ID, VHARN_ID, torreUpdate({ width: 2, height: 2 }));
      expect(table.tokens.rowOf(ESTRADA_LYRA_ID).token).toMatchObject({
        width: 2,
        height: 2,
        activeFormId: null,
      });
    });
  });
});
