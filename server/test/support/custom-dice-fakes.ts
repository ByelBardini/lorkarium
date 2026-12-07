import type { CustomDiceChangedDto, CustomDieFaceDto } from '@lorkarium/contracts';
import type { AssetPo } from '../../src/modules/assets/assets.po';
import type {
  CustomDieChanges,
  CustomDieSymbolWrite,
  CustomDieWrite,
} from '../../src/modules/custom-dice/custom-dice.dao';
import type { CustomDicePublisherPort } from '../../src/modules/custom-dice/custom-dice-publisher.port';
import type { CustomDiePo, CustomDieSymbolPo } from '../../src/modules/custom-dice/custom-dice.po';
import type {
  CustomDiceDaos,
  CustomDiceServiceDeps,
} from '../../src/modules/custom-dice/custom-dice.service';
import { lyraPortraitPo } from './assets-factories';
import { AssetsDaoFake } from './assets-fakes';
import { ClockFake } from './auth-fakes';
import { ANA_ID } from './auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from './campaigns-fakes';
import {
  BIA_ID,
  CAIO_ID,
  DUDA_ID,
  QUELM_ID,
  VHARN_ID,
  campaignMemberPo,
  campaignPo,
} from './campaigns-factories';
import { OwnerPlanCampaignsDaoFake } from './library-fakes';

export const FATE_ID = '1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
export const LORK_ID = '2e3f4051-6b7c-4d8e-9f0a-1b2c3d4e5f60';
export const QUELM_DIE_ID = '3f405162-7c8d-4e9f-8a1b-2c3d4e5f6071';
export const SUCESSO_ID = '40516273-8d9e-4f0a-9b2c-3d4e5f607182';
export const FALHA_ID = '51627384-9e0f-4a1b-8c3d-4e5f60718293';
export const VANTAGEM_ID = '62738495-0f1a-4b2c-9d4e-5f60718293a4';
export const QUELM_SYMBOL_ID = '738495a6-1a2b-4c3d-8e5f-60718293a4b5';
export const FACE_IMAGE_ID = '8495a6b7-2b3c-4d4e-9f60-718293a4b5c6';

const CREATED = new Date('2026-12-06T12:00:00Z');

/** A face with one option, or blank when nothing is given. */
export function faceOf(
  label: string,
  options: CustomDieFaceDto['options'] = [],
  imageAssetId: string | null = null,
): CustomDieFaceDto {
  return { label, imageAssetId, options };
}

/** The six faces of a Fate die: two +, two − and two blanks. */
export function fateFaces(): CustomDieFaceDto[] {
  const plus = faceOf('+', [{ symbols: [], value: 1 }]);
  const minus = faceOf('−', [{ symbols: [], value: -1 }]);
  return [plus, plus, minus, minus, faceOf(''), faceOf('')];
}

/** Eight faces of a Lork d8: four give Sucesso, one is mixed (Sucesso or Vantagem), three blank. */
export function lorkFaces(): CustomDieFaceDto[] {
  const sucesso = { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null };
  const vantagem = { symbols: [{ symbolId: VANTAGEM_ID, count: 1 }], value: null };
  const hit = faceOf('S', [sucesso]);
  return [
    hit,
    hit,
    hit,
    hit,
    faceOf('S/V', [sucesso, vantagem]),
    faceOf(''),
    faceOf(''),
    faceOf(''),
  ];
}

/** Fate of Vharn, a d6 with code F. */
export function customDiePo(overrides: Partial<CustomDiePo> = {}): CustomDiePo {
  return {
    id: FATE_ID,
    campaignId: VHARN_ID,
    code: 'F',
    name: 'Fate',
    shape: 'd6',
    faces: fateFaces(),
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

/** Sucesso of Vharn, unpaired. */
export function customDieSymbolPo(overrides: Partial<CustomDieSymbolPo> = {}): CustomDieSymbolPo {
  return {
    id: SUCESSO_ID,
    campaignId: VHARN_ID,
    name: 'Sucesso',
    color: 'gold',
    cancelsSymbolId: null,
    createdAt: CREATED,
    ...overrides,
  };
}

/** A `die_face` image of Vharn. */
export function faceImagePo(overrides: Partial<AssetPo> = {}): AssetPo {
  return lyraPortraitPo({
    id: FACE_IMAGE_ID,
    purpose: 'die_face',
    width: 128,
    height: 128,
    ...overrides,
  });
}

type DiceOperations = CustomDiceDaos['dice'];

/** In-memory dice and symbols of every table; each write records its name in the journal. New
 *  rows get the ids `new-die-N` / `new-symbol-N`. */
export class CustomDiceDaoFake implements DiceOperations {
  readonly faceAssets = new Map<string, readonly string[]>();

  constructor(
    private readonly journal: string[],
    readonly dice: CustomDiePo[] = [],
    readonly symbols: CustomDieSymbolPo[] = [],
  ) {}

  async listOf(campaignId: string): Promise<CustomDiePo[]> {
    return this.dice.filter((die) => die.campaignId === campaignId);
  }

  async symbolsOf(campaignId: string): Promise<CustomDieSymbolPo[]> {
    return this.symbols.filter((symbol) => symbol.campaignId === campaignId);
  }

  async insertDie(campaignId: string, write: CustomDieWrite): Promise<CustomDiePo> {
    this.journal.push('insertDie');
    const die = customDiePo({ ...write, campaignId, id: `new-die-${this.dice.length + 1}` });
    this.dice.push(die);
    return die;
  }

  async updateDie(
    campaignId: string,
    dieId: string,
    changes: CustomDieChanges,
  ): Promise<CustomDiePo | undefined> {
    this.journal.push('updateDie');
    const die = this.dice.find((row) => row.campaignId === campaignId && row.id === dieId);
    return die && Object.assign(die, changes);
  }

  async deleteDie(campaignId: string, dieId: string): Promise<boolean> {
    this.journal.push('deleteDie');
    const index = this.dice.findIndex((row) => row.campaignId === campaignId && row.id === dieId);
    if (index >= 0) this.dice.splice(index, 1);
    return index >= 0;
  }

  async setFaceAssets(dieId: string, assetIds: readonly string[]): Promise<void> {
    this.journal.push('setFaceAssets');
    this.faceAssets.set(dieId, [...new Set(assetIds)]);
  }

  async diceUsingSymbol(campaignId: string, symbolId: string): Promise<string[]> {
    const gives = (die: CustomDiePo): boolean =>
      die.faces.some((face) =>
        face.options.some((option) => option.symbols.some((s) => s.symbolId === symbolId)),
      );
    return (await this.listOf(campaignId)).filter(gives).map((die) => die.name);
  }

  async insertSymbol(campaignId: string, write: CustomDieSymbolWrite): Promise<CustomDieSymbolPo> {
    this.journal.push('insertSymbol');
    const id = `new-symbol-${this.symbols.length + 1}`;
    const symbol = customDieSymbolPo({ ...write, campaignId, id });
    this.symbols.push(symbol);
    return symbol;
  }

  async updateSymbol(
    campaignId: string,
    symbolId: string,
    write: CustomDieSymbolWrite,
  ): Promise<CustomDieSymbolPo | undefined> {
    this.journal.push(`updateSymbol:${symbolId}`);
    const symbol = this.symbols.find((row) => row.campaignId === campaignId && row.id === symbolId);
    return symbol && Object.assign(symbol, write);
  }

  async deleteSymbol(campaignId: string, symbolId: string): Promise<boolean> {
    this.journal.push('deleteSymbol');
    const index = this.symbols.findIndex((r) => r.campaignId === campaignId && r.id === symbolId);
    if (index < 0) return false;
    this.symbols.splice(index, 1);
    for (const row of this.symbols)
      if (row.cancelsSymbolId === symbolId) row.cancelsSymbolId = null;
    return true;
  }
}

/** Keeps every `customDice:changed`, writing 'publish' to the journal. */
export class CustomDicePublisherFake implements CustomDicePublisherPort {
  readonly events: CustomDiceChangedDto[] = [];

  constructor(private readonly journal: string[]) {}

  customDiceChanged(event: CustomDiceChangedDto): void {
    this.journal.push('publish');
    this.events.push(event);
  }
}

/** Ana owns and masters Vharn, Caio co-masters it, Bia plays and Duda watches; Quelm has its own
 *  die and symbol. The owner is on amigo_do_dono until a spec sets `campaigns.owner`. The journal
 *  reads `lock → … → commit → publish`; a failed work rolls the rows back. */
export class CustomDiceHarness {
  readonly journal: string[] = [];
  readonly dice = new CustomDiceDaoFake(
    this.journal,
    [customDiePo({ id: QUELM_DIE_ID, campaignId: QUELM_ID, code: 'Q', name: 'Quelm' })],
    [customDieSymbolPo({ id: QUELM_SYMBOL_ID, campaignId: QUELM_ID, name: 'Brilho' })],
  );
  readonly campaigns = new OwnerPlanCampaignsDaoFake(this.journal, [campaignPo({ id: VHARN_ID })]);
  readonly assets = new AssetsDaoFake(this.journal);
  readonly publisher = new CustomDicePublisherFake(this.journal);
  readonly daos: CustomDiceDaos = {
    campaigns: this.campaigns,
    dice: this.dice,
    assets: this.assets,
  };
  readonly members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
    campaignMemberPo({ userId: ANA_ID, role: 'master', campaignId: VHARN_ID }),
    campaignMemberPo({ userId: CAIO_ID, role: 'master', campaignId: VHARN_ID }),
    campaignMemberPo({ userId: BIA_ID, role: 'player', campaignId: VHARN_ID }),
    campaignMemberPo({ userId: DUDA_ID, role: 'spectator', campaignId: VHARN_ID }),
  ]);
  readonly deps: CustomDiceServiceDeps = {
    members: this.members,
    read: this.daos,
    transaction: async (work) => {
      const saved = structuredClone({ dice: this.dice.dice, symbols: this.dice.symbols });
      try {
        const result = await work(this.daos);
        this.journal.push('commit');
        return result;
      } catch (error) {
        this.dice.dice.splice(0, this.dice.dice.length, ...saved.dice);
        this.dice.symbols.splice(0, this.dice.symbols.length, ...saved.symbols);
        throw error;
      }
    },
    publisher: this.publisher,
    clock: new ClockFake(new Date('2026-12-06T15:00:00Z')),
  };

  as(userId: string = ANA_ID): { campaignId: string; userId: string } {
    return { campaignId: VHARN_ID, userId };
  }
}
