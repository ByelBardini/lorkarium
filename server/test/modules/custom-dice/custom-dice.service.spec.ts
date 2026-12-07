import { beforeEach, describe, expect, it } from 'vitest';
import { CustomDiceService } from '../../../src/modules/custom-dice/custom-dice.service';
import { BIA_ID, CAIO_ID, DUDA_ID, VHARN_ID } from '../../support/campaigns-factories';
import {
  CustomDiceHarness,
  FACE_IMAGE_ID,
  FALHA_ID,
  FATE_ID,
  LORK_ID,
  QUELM_DIE_ID,
  SUCESSO_ID,
  customDiePo,
  customDieSymbolPo,
  faceImagePo,
  faceOf,
  fateFaces,
  lorkFaces,
} from '../../support/custom-dice-fakes';
import { planAccount } from '../../support/plan-account-fakes';

const fate = { code: 'F', name: 'Fate', shape: 'd6' as const, faces: fateFaces() };

function fiveDice() {
  return Array.from({ length: 5 }, (_, index) =>
    customDiePo({ id: `0000000${index}-0000-4000-8000-000000000000`, code: `D${index}` }),
  );
}

describe('CustomDiceService', () => {
  let h: CustomDiceHarness;
  let service: CustomDiceService;

  beforeEach(() => {
    h = new CustomDiceHarness();
    service = new CustomDiceService(h.deps);
  });

  describe('creating a die', () => {
    it('saves before publishing, and the event carries the whole catalog of the table', async () => {
      h.dice.symbols.push(customDieSymbolPo());

      const created = await service.createDie(h.as(), fate);

      expect(created).toMatchObject({ code: 'F', name: 'Fate', shape: 'd6', planLocked: false });
      expect(h.journal).toEqual(['lock', 'insertDie', 'commit', 'publish']);
      expect(h.publisher.events).toEqual([
        {
          campaignId: VHARN_ID,
          at: '2026-12-06T15:00:00.000Z',
          catalog: {
            symbols: [{ id: SUCESSO_ID, name: 'Sucesso', color: 'gold', cancels: null }],
            dice: [created],
          },
        },
      ]);
    });

    it('lets the co-master create too', async () => {
      await expect(service.createDie(h.as(CAIO_ID), fate)).resolves.toMatchObject({ code: 'F' });
    });

    it.each([BIA_ID, DUDA_ID])('refuses %s (player, spectator) before locking', async (userId) => {
      await expect(service.createDie(h.as(userId), fate)).rejects.toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
      expect(h.journal).toEqual([]);
    });

    it('keeps the images of the faces held by the die', async () => {
      h.assets.rows.push(faceImagePo());
      const faces = fateFaces();
      faces[0] = faceOf('+', [{ symbols: [], value: 1 }], FACE_IMAGE_ID);

      const created = await service.createDie(h.as(), { ...fate, faces });

      expect(h.dice.faceAssets.get(created.id)).toEqual([FACE_IMAGE_ID]);
    });

    it('refuses an image of another table with ASSET_NOT_FOUND and publishes nothing', async () => {
      h.assets.rows.push(faceImagePo({ campaignId: 'quelm' }));
      const faces = fateFaces();
      faces[0] = faceOf('+', [{ symbols: [], value: 1 }], FACE_IMAGE_ID);

      await expect(service.createDie(h.as(), { ...fate, faces })).rejects.toThrow(
        expect.objectContaining({ code: 'ASSET_NOT_FOUND' }),
      );
      expect(h.dice.dice.map((die) => die.campaignId)).not.toContain(VHARN_ID);
      expect(h.publisher.events).toEqual([]);
    });

    it('refuses a code already used in the table, whatever its case', async () => {
      h.dice.dice.push(customDiePo());

      await expect(service.createDie(h.as(), { ...fate, code: 'f' })).rejects.toThrow(
        expect.objectContaining({ code: 'CUSTOM_DIE_CODE_TAKEN' }),
      );
    });

    it('takes the code of a die of another table', async () => {
      await expect(service.createDie(h.as(), { ...fate, code: 'Q' })).resolves.toMatchObject({
        code: 'Q',
      });
    });

    it('refuses a die the game-core refuses with INVALID_CUSTOM_DIE', async () => {
      const lork = { code: 'L8', name: 'Lork', shape: 'd8' as const, faces: lorkFaces() };

      await expect(service.createDie(h.as(), lork)).rejects.toThrow(
        expect.objectContaining({ code: 'INVALID_CUSTOM_DIE' }),
      );
    });
  });

  describe("the owner's plan", () => {
    it('a narrador table with 5 dice refuses the 6th with PLAN_LIMIT', async () => {
      h.campaigns.owner = planAccount({ plan: 'narrador' });
      h.dice.dice.push(...fiveDice());

      await expect(service.createDie(h.as(), fate)).rejects.toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', reason: 'room', stored: 5, limit: 5 }),
      );
      expect(h.journal).toEqual(['lock']);
    });

    it('a free table refuses its first die with PLAN_LIMIT, limit 0', async () => {
      h.campaigns.owner = planAccount({ plan: 'free' });

      await expect(service.createDie(h.as(), fate)).rejects.toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', resource: 'customDice', limit: 0 }),
      );
    });

    it('a die past the plan is read only: editing it is PLAN_LIMIT readOnly', async () => {
      h.campaigns.owner = planAccount({ plan: 'free' });
      h.dice.dice.push(customDiePo());

      await expect(service.updateDie(h.as(), FATE_ID, { name: 'Fudge' })).rejects.toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', reason: 'readOnly' }),
      );
      expect(h.dice.dice.find((die) => die.id === FATE_ID)?.name).toBe('Fate');
    });

    it('a die past the plan is still deleted', async () => {
      h.campaigns.owner = planAccount({ plan: 'free' });
      h.dice.dice.push(customDiePo());

      await service.deleteDie(h.as(), FATE_ID);

      expect(h.dice.dice.map((die) => die.id)).not.toContain(FATE_ID);
      expect(h.journal).toEqual(['lock', 'deleteDie', 'commit', 'publish']);
    });

    it('the read marks planLocked the dice past the plan', async () => {
      h.campaigns.owner = planAccount({ plan: 'free' });
      h.dice.dice.push(customDiePo());

      const catalog = await service.catalog(h.as(DUDA_ID));

      expect(catalog.dice.map((die) => die.planLocked)).toEqual([true]);
    });
  });

  describe('editing and deleting a die', () => {
    beforeEach(() => h.dice.dice.push(customDiePo()));

    it('renames the die and keeps its faces and images', async () => {
      const saved = await service.updateDie(h.as(), FATE_ID, { name: 'Fudge' });

      expect(saved).toMatchObject({ name: 'Fudge', faces: fateFaces() });
      expect(h.journal).toEqual(['lock', 'updateDie', 'commit', 'publish']);
    });

    it('checks new faces against the stored code and shape', async () => {
      const update = service.updateDie(h.as(), FATE_ID, { faces: fateFaces().slice(0, 5) });

      await expect(update).rejects.toThrow(
        expect.objectContaining({
          code: 'INVALID_CUSTOM_DIE',
          message: 'Custom die F has 5 faces: expected 6 for d6.',
        }),
      );
    });

    it('replaces the face images with the new faces', async () => {
      h.assets.rows.push(faceImagePo());
      const faces = fateFaces();
      faces[5] = faceOf('', [], FACE_IMAGE_ID);

      await service.updateDie(h.as(), FATE_ID, { faces });

      expect(h.dice.faceAssets.get(FATE_ID)).toEqual([FACE_IMAGE_ID]);
      expect(h.journal).toContain('setFaceAssets');
    });

    it.each([
      ['edit', (s: CustomDiceService) => s.updateDie(h.as(), QUELM_DIE_ID, { name: 'X' })],
      ['delete', (s: CustomDiceService) => s.deleteDie(h.as(), QUELM_DIE_ID)],
    ])('cannot %s a die of another table: CUSTOM_DIE_NOT_FOUND', async (_, act) => {
      await expect(act(service)).rejects.toThrow(
        expect.objectContaining({ code: 'CUSTOM_DIE_NOT_FOUND' }),
      );
      expect(h.dice.dice.map((die) => die.id)).toContain(QUELM_DIE_ID);
    });
  });

  describe('symbols', () => {
    beforeEach(() => h.dice.symbols.push(customDieSymbolPo()));

    it('creates Falha cancelling Sucesso and writes the pair on both', async () => {
      const created = await service.createSymbol(h.as(), {
        name: 'Falha',
        color: 'violet',
        cancels: SUCESSO_ID,
      });

      const sucesso = h.dice.symbols.find((symbol) => symbol.id === SUCESSO_ID);
      expect(created).toMatchObject({ name: 'Falha', cancels: SUCESSO_ID });
      expect(sucesso?.cancelsSymbolId).toBe(created.id);
      expect(h.journal).toEqual([
        'lock',
        'insertSymbol',
        `updateSymbol:${SUCESSO_ID}`,
        'commit',
        'publish',
      ]);
    });

    it('refuses a name already used with SYMBOL_NAME_TAKEN', async () => {
      const create = service.createSymbol(h.as(), {
        name: 'SUCESSO',
        color: 'rose',
        cancels: null,
      });

      await expect(create).rejects.toThrow(expect.objectContaining({ code: 'SYMBOL_NAME_TAKEN' }));
    });

    it('refuses a 31st symbol with SYMBOL_LIMIT', async () => {
      for (let index = 1; index < 30; index += 1)
        h.dice.symbols.push(customDieSymbolPo({ id: `symbol-${index}`, name: `S${index}` }));

      const create = service.createSymbol(h.as(), { name: 'Mais', color: 'rose', cancels: null });

      await expect(create).rejects.toThrow(expect.objectContaining({ code: 'SYMBOL_LIMIT' }));
    });

    it('unpairing a symbol unpairs its partner too', async () => {
      h.dice.symbols[1]!.cancelsSymbolId = FALHA_ID;
      h.dice.symbols.push(
        customDieSymbolPo({ id: FALHA_ID, name: 'Falha', cancelsSymbolId: SUCESSO_ID }),
      );

      await service.updateSymbol(h.as(), FALHA_ID, { name: 'Falha', color: 'rose', cancels: null });

      const pairs = h.dice.symbols.map((symbol) => [symbol.name, symbol.cancelsSymbolId]);
      expect(pairs).toContainEqual(['Sucesso', null]);
      expect(pairs).toContainEqual(['Falha', null]);
    });

    it('refuses to delete a symbol in use with SYMBOL_IN_USE and the names of the dice', async () => {
      const gives = { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null };
      const faces = fateFaces();
      faces[0] = faceOf('S', [gives]);
      h.dice.dice.push(customDiePo({ id: LORK_ID, name: 'Lork', faces }));

      await expect(service.deleteSymbol(h.as(), SUCESSO_ID)).rejects.toThrow(
        expect.objectContaining({ code: 'SYMBOL_IN_USE', dieNames: ['Lork'] }),
      );
      expect(h.dice.symbols.map((symbol) => symbol.id)).toContain(SUCESSO_ID);
    });

    it('deletes a symbol nobody uses', async () => {
      await service.deleteSymbol(h.as(), SUCESSO_ID);

      expect(h.dice.symbols.map((symbol) => symbol.id)).not.toContain(SUCESSO_ID);
      expect(h.publisher.events[0]?.catalog.symbols).toEqual([]);
    });

    it('cannot delete the symbol of another table: SYMBOL_NOT_FOUND', async () => {
      const remove = service.deleteSymbol(h.as(), 'not-of-vharn');

      await expect(remove).rejects.toThrow(expect.objectContaining({ code: 'SYMBOL_NOT_FOUND' }));
    });
  });

  describe('reading the catalog', () => {
    it('the spectator reads only the dice and symbols of the table', async () => {
      h.dice.dice.push(customDiePo());

      const catalog = await service.catalog(h.as(DUDA_ID));

      expect(catalog.dice.map((die) => die.id)).toEqual([FATE_ID]);
      expect(catalog.symbols).toEqual([]);
    });

    it('someone outside the table gets CAMPAIGN_NOT_FOUND', async () => {
      await expect(service.catalog(h.as('outsider'))).rejects.toThrow(
        expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
      );
    });
  });
});
