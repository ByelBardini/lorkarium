import { describe, expect, it } from 'vitest';
import { CampaignAccessBo } from '../../../src/modules/campaigns/campaign-access.bo';
import {
  CustomDiceBo,
  faceImageIdsOf,
  toCoreSymbol,
} from '../../../src/modules/custom-dice/custom-dice.bo';
import { ANA_ID } from '../../support/auth-factories';
import { VHARN_ID } from '../../support/campaigns-factories';
import {
  FACE_IMAGE_ID,
  FALHA_ID,
  LORK_ID,
  QUELM_SYMBOL_ID,
  SUCESSO_ID,
  VANTAGEM_ID,
  customDiePo,
  customDieSymbolPo,
  faceImagePo,
  faceOf,
  fateFaces,
  lorkFaces,
} from '../../support/custom-dice-fakes';

const sucesso = customDieSymbolPo();
const falha = customDieSymbolPo({ id: FALHA_ID, name: 'Falha', color: 'violet' });
const vantagem = customDieSymbolPo({ id: VANTAGEM_ID, name: 'Vantagem', color: 'moss' });

function rulesWith(
  overrides: Partial<ConstructorParameters<typeof CustomDiceBo>[0]> = {},
): CustomDiceBo {
  return new CustomDiceBo({
    campaignId: VHARN_ID,
    dice: [customDiePo()],
    symbols: [sucesso, falha, vantagem],
    ...overrides,
  });
}

function accessAs(role: 'master' | 'player' | 'spectator' | null): CampaignAccessBo {
  return new CampaignAccessBo({ campaignId: VHARN_ID, userId: ANA_ID, role });
}

describe('CustomDiceBo.requireManager', () => {
  it('lets a master (owner or co-master) edit the dice', () => {
    expect(() => CustomDiceBo.requireManager(accessAs('master'), 'create a die')).not.toThrow();
  });

  it.each(['player', 'spectator'] as const)('refuses the %s with FORBIDDEN', (role) => {
    expect(() => CustomDiceBo.requireManager(accessAs(role), 'create a die')).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('answers CAMPAIGN_NOT_FOUND to someone outside the table', () => {
    expect(() => CustomDiceBo.requireManager(accessAs(null), 'create a die')).toThrow(
      expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
    );
  });
});

describe('CustomDiceBo.requireDie', () => {
  it('accepts a Fate d6 and a Lork d8 over the symbols of the table', () => {
    const rules = rulesWith();
    const fate = { code: 'F', shape: 'd6' as const, faces: fateFaces() };
    const lork = { code: 'L8', shape: 'd8' as const, faces: lorkFaces() };

    expect(rules.requireDie(fate)).toEqual(fate);
    expect(rules.requireDie(lork)).toEqual(lork);
  });

  it('reads the stored pair as the cancels of the game-core', () => {
    const paired = customDieSymbolPo({ id: FALHA_ID, name: 'Falha', cancelsSymbolId: SUCESSO_ID });

    expect(toCoreSymbol(paired)).toEqual({ id: FALHA_ID, name: 'Falha', cancels: SUCESSO_ID });
  });

  it('refuses a d8 with 7 faces with INVALID_CUSTOM_DIE and the message of the domain', () => {
    const faces = lorkFaces().slice(0, 7);

    expect(() => rulesWith().requireDie({ code: 'L8', shape: 'd8', faces })).toThrow(
      expect.objectContaining({
        code: 'INVALID_CUSTOM_DIE',
        message: 'Custom die L8 has 7 faces: expected 8 for d8.',
      }),
    );
  });

  it('refuses a face that gives a symbol of another table', () => {
    const faces = fateFaces();
    faces[0] = faceOf('Q', [{ symbols: [{ symbolId: QUELM_SYMBOL_ID, count: 1 }], value: null }]);

    expect(() => rulesWith().requireDie({ code: 'F', shape: 'd6', faces })).toThrow(
      expect.objectContaining({
        code: 'INVALID_CUSTOM_DIE',
        message: expect.stringContaining(`unknown symbol '${QUELM_SYMBOL_ID}'`),
      }),
    );
  });
});

describe('CustomDiceBo dice of the table', () => {
  it('refuses a code already used, whatever its case, with CUSTOM_DIE_CODE_TAKEN', () => {
    expect(() => rulesWith().requireFreeCode('f')).toThrow(
      expect.objectContaining({ code: 'CUSTOM_DIE_CODE_TAKEN' }),
    );
    expect(() => rulesWith().requireFreeCode('L8')).not.toThrow();
  });

  it('refuses the 51st die with CUSTOM_DICE_LIMIT, the technical ceiling', () => {
    const dice = Array.from({ length: 50 }, (_, index) => customDiePo({ code: `D${index}` }));

    expect(() => rulesWith({ dice }).requireDieRoom()).toThrow(
      expect.objectContaining({ code: 'CUSTOM_DICE_LIMIT' }),
    );
    expect(() => rulesWith({ dice: dice.slice(1) }).requireDieRoom()).not.toThrow();
  });

  it('finds a die with its rank among the dice of the table', () => {
    const lork = customDiePo({ id: LORK_ID, code: 'L8' });

    expect(rulesWith({ dice: [customDiePo(), lork] }).dieOf(LORK_ID)).toEqual({
      die: lork,
      rank: 1,
    });
  });

  it('answers CUSTOM_DIE_NOT_FOUND for a die that is not of the table', () => {
    expect(() => rulesWith().dieOf(LORK_ID)).toThrow(
      expect.objectContaining({ code: 'CUSTOM_DIE_NOT_FOUND' }),
    );
  });
});

describe('CustomDiceBo symbols of the table', () => {
  it('refuses the 31st symbol with SYMBOL_LIMIT', () => {
    const symbols = Array.from({ length: 30 }, (_, index) =>
      customDieSymbolPo({ id: `symbol-${index}`, name: `S${index}` }),
    );

    expect(() => rulesWith({ symbols }).requireSymbolRoom()).toThrow(
      expect.objectContaining({ code: 'SYMBOL_LIMIT' }),
    );
    expect(() => rulesWith({ symbols: symbols.slice(1) }).requireSymbolRoom()).not.toThrow();
  });

  it('refuses a name already used, whatever its case, but not the symbol own name', () => {
    expect(() => rulesWith().requireFreeSymbolName('  falha ', null)).toThrow(
      expect.objectContaining({ code: 'SYMBOL_NAME_TAKEN' }),
    );
    expect(() => rulesWith().requireFreeSymbolName('FALHA', FALHA_ID)).not.toThrow();
  });

  it('answers SYMBOL_NOT_FOUND for a symbol of another table', () => {
    expect(() => rulesWith().symbolOf(QUELM_SYMBOL_ID)).toThrow(
      expect.objectContaining({ code: 'SYMBOL_NOT_FOUND' }),
    );
  });
});

describe('CustomDiceBo.pairWrites', () => {
  it('writes the pair on the partner too: Falha cancels Sucesso → Sucesso cancels Falha', () => {
    const writes = rulesWith().pairWrites(FALHA_ID, SUCESSO_ID);

    expect(writes).toEqual([
      { id: SUCESSO_ID, write: { name: 'Sucesso', color: 'gold', cancelsSymbolId: FALHA_ID } },
    ]);
  });

  it('pairs a new symbol, not yet in the list', () => {
    const rules = rulesWith({ symbols: [sucesso] });

    expect(rules.pairWrites('new-symbol', SUCESSO_ID)).toEqual([
      { id: SUCESSO_ID, write: { name: 'Sucesso', color: 'gold', cancelsSymbolId: 'new-symbol' } },
    ]);
  });

  it('drops the old partner when the symbol is unpaired or paired elsewhere', () => {
    const paired = [
      customDieSymbolPo({ cancelsSymbolId: FALHA_ID }),
      customDieSymbolPo({ ...falha, cancelsSymbolId: SUCESSO_ID }),
      vantagem,
    ];
    const rules = rulesWith({ symbols: paired });
    const unpaired = { name: 'Sucesso', color: 'gold', cancelsSymbolId: null };

    expect(rules.pairWrites(FALHA_ID, null)).toEqual([{ id: SUCESSO_ID, write: unpaired }]);
    expect(rules.pairWrites(FALHA_ID, VANTAGEM_ID)).toEqual([
      { id: SUCESSO_ID, write: unpaired },
      { id: VANTAGEM_ID, write: { name: 'Vantagem', color: 'moss', cancelsSymbolId: FALHA_ID } },
    ]);
  });

  it('writes nothing when the pair is already as asked', () => {
    const paired = [customDieSymbolPo({ cancelsSymbolId: FALHA_ID }), falha];

    expect(rulesWith({ symbols: paired }).pairWrites(FALHA_ID, SUCESSO_ID)).toEqual([]);
  });

  it('refuses a partner of another table with INVALID_SYMBOL_PAIR', () => {
    expect(() => rulesWith().pairWrites(FALHA_ID, QUELM_SYMBOL_ID)).toThrow(
      expect.objectContaining({ code: 'INVALID_SYMBOL_PAIR' }),
    );
  });

  it('refuses a partner already paired with a third symbol', () => {
    const paired = [customDieSymbolPo({ cancelsSymbolId: VANTAGEM_ID }), falha, vantagem];

    expect(() => rulesWith({ symbols: paired }).pairWrites(FALHA_ID, SUCESSO_ID)).toThrow(
      expect.objectContaining({ code: 'INVALID_SYMBOL_PAIR' }),
    );
  });

  it('refuses a symbol that cancels itself', () => {
    expect(() => rulesWith().pairWrites(FALHA_ID, FALHA_ID)).toThrow(
      expect.objectContaining({ code: 'INVALID_SYMBOL_PAIR' }),
    );
  });
});

describe('face images', () => {
  const faces = [faceOf('+', [], FACE_IMAGE_ID), faceOf('+', [], FACE_IMAGE_ID), faceOf('')];

  it('lists each image of the faces once', () => {
    expect(faceImageIdsOf(faces)).toEqual([FACE_IMAGE_ID]);
  });

  it('accepts a die_face image of the table and hands its id back', () => {
    expect(rulesWith().requireFaceImages(faces, [faceImagePo()])).toEqual([FACE_IMAGE_ID]);
  });

  it('refuses an image missing from the table with ASSET_NOT_FOUND', () => {
    expect(() => rulesWith().requireFaceImages(faces, [])).toThrow(
      expect.objectContaining({ code: 'ASSET_NOT_FOUND', assetId: FACE_IMAGE_ID }),
    );
  });

  it('refuses an image of the table with another purpose', () => {
    const token = faceImagePo({ purpose: 'token' });

    expect(() => rulesWith().requireFaceImages(faces, [token])).toThrow(
      expect.objectContaining({ code: 'ASSET_NOT_FOUND' }),
    );
  });

  it('refuses a die_face image of another table', () => {
    const elsewhere = faceImagePo({ campaignId: 'another-table' });

    expect(() => rulesWith().requireFaceImages(faces, [elsewhere])).toThrow(
      expect.objectContaining({ code: 'ASSET_NOT_FOUND' }),
    );
  });
});
