import type {
  CreateCustomDieRequestDto,
  CreateCustomDieSymbolRequestDto,
  CustomDiceCatalogDto,
  CustomDieDto,
  CustomDieFaceDto,
  CustomDieSymbolDto,
  DiceChosenDto,
  DiceRolledDto,
  UpdateCustomDieRequestDto,
  UpdateCustomDieSymbolRequestDto,
} from '@lorkarium/contracts';
import type { CustomDiceApi, CustomDiceResult } from '@/services/custom-dice-api';
import type { CustomDiceCatalogListener, CustomDiceEvents } from '@/services/custom-dice-events';
import type { Unsubscribe } from '@/services/realtime-transport';
import { VHARN } from './campaigns-api-fake';
import { biaRolled } from './dice-fixtures';
import { BIA_AT_TABLE } from './table-session-fixtures';
import { ScriptedAnswers } from './scripted-answers';

export const SUCESSO_ID = '1e2d3c4b-5a69-4788-9a1b-2c3d4e5f6a7b';
export const FALHA_ID = '2f3e4d5c-6b7a-4899-8b2c-3d4e5f6a7b8c';
export const FATE_ID = '3a4b5c6d-7e8f-4a0b-9c1d-2e3f4a5b6c7d';
export const LORK_ID = '4b5c6d7e-8f9a-4b1c-8d2e-3f4a5b6c7d8e';
export const LORK_ROLL_ID = '5c6d7e8f-9a0b-4c2d-9e3f-4a5b6c7d8e9f';

/** Sucesso and Falha cancel each other 1 to 1. */
export const SUCESSO: CustomDieSymbolDto = {
  id: SUCESSO_ID,
  name: 'Sucesso',
  color: 'gold',
  cancels: FALHA_ID,
};
export const FALHA: CustomDieSymbolDto = {
  id: FALHA_ID,
  name: 'Falha',
  color: '#7c3aed',
  cancels: SUCESSO_ID,
};

function valueFace(label: string, value: number | null): CustomDieFaceDto {
  return { label, imageAssetId: null, options: value === null ? [] : [{ symbols: [], value }] };
}

function symbolFace(symbolId: string, count: number): CustomDieFaceDto {
  return {
    label: '',
    imageAssetId: null,
    options: [{ symbols: [{ symbolId, count }], value: null }],
  };
}

/** Sucesso or Falha, the roller's pick: the mixed face of the Lork die. */
const MIXED_FACE: CustomDieFaceDto = {
  label: '?',
  imageAssetId: null,
  options: [
    { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null },
    { symbols: [{ symbolId: FALHA_ID, count: 1 }], value: null },
  ],
};

/** `4dF`: a d6 of two +, two − and two blanks. */
export const FATE: CustomDieDto = {
  id: FATE_ID,
  code: 'F',
  name: 'Fate',
  shape: 'd6',
  faces: [
    valueFace('+', 1),
    valueFace('+', 1),
    valueFace('', null),
    valueFace('', null),
    valueFace('−', -1),
    valueFace('−', -1),
  ],
  planLocked: false,
};

/** `dL4`: a d4 of Sucesso, Sucesso ×2, Falha and the mixed face. */
export const LORK: CustomDieDto = {
  id: LORK_ID,
  code: 'L',
  name: 'Lork',
  shape: 'd4',
  faces: [
    symbolFace(SUCESSO_ID, 1),
    symbolFace(SUCESSO_ID, 2),
    symbolFace(FALHA_ID, 1),
    MIXED_FACE,
  ],
  planLocked: false,
};

/** The table's catalog with both symbols and both dice. */
export function vharnCatalog(overrides: Partial<CustomDiceCatalogDto> = {}): CustomDiceCatalogDto {
  return { symbols: [SUCESSO, FALHA], dice: [FATE, LORK], ...overrides };
}

/** A die as the create request (and the roll's copy) carries it: no id, no plan lock.
 *
 *  Example: `api.createDie(VHARN.id, dieInputOf(FATE))` */
export function dieInputOf({ code, name, shape, faces }: CustomDieDto): CreateCustomDieRequestDto {
  return { code, name, shape, faces };
}

/** A symbol as its create or update body carries it. */
export function symbolInputOf({ name, color, cancels }: CustomDieSymbolDto) {
  return { name, color, cancels };
}

const LORK_COPY = dieInputOf(LORK);

/** Bia's `2dL`: Sucesso ×2 and the mixed face, waiting for her pick until 20:05.
 *
 *  Example: `history.apply({ kind: 'diceRolled', event: lorkRolled() }, 1000)` */
export function lorkRolled(overrides: Partial<DiceRolledDto> = {}): DiceRolledDto {
  return biaRolled({
    rollId: LORK_ROLL_ID,
    label: null,
    throw: null,
    parts: [
      {
        label: null,
        expression: '2dL',
        total: 0,
        dice: [
          { sides: 4, value: 2, status: 'kept', custom: { die: 0, face: 1 } },
          { sides: 4, value: 4, status: 'kept', custom: { die: 0, face: 3 } },
        ],
        tally: { raw: { [SUCESSO_ID]: 2 }, net: { [SUCESSO_ID]: 2 }, value: 0, pending: 1 },
      },
    ],
    total: 0,
    customDice: [LORK_COPY],
    customSymbols: [SUCESSO, FALHA],
    choice: { pending: true, closesAt: '2026-10-25T20:05:00.000Z' },
    ...overrides,
  });
}

/** Bia picked Falha on her mixed face: Sucesso 2 − Falha 1 = 1 net. */
export function lorkChosen(overrides: Partial<DiceChosenDto> = {}): DiceChosenDto {
  return {
    campaignId: VHARN.id,
    rollId: LORK_ROLL_ID,
    chooserId: BIA_AT_TABLE.userId,
    picks: [{ part: 0, die: 1, option: 1 }],
    parts: [
      {
        tally: {
          raw: { [SUCESSO_ID]: 2, [FALHA_ID]: 1 },
          net: { [SUCESSO_ID]: 1 },
          value: 0,
          pending: 0,
        },
      },
    ],
    at: '2026-10-25T20:01:00.000Z',
    ...overrides,
  };
}

type Answers = {
  list: CustomDiceResult<CustomDiceCatalogDto>;
  createDie: CustomDiceResult<CustomDieDto>;
  updateDie: CustomDiceResult<CustomDieDto>;
  deleteDie: CustomDiceResult<null>;
  createSymbol: CustomDiceResult<CustomDieSymbolDto>;
  updateSymbol: CustomDiceResult<CustomDieSymbolDto>;
  deleteSymbol: CustomDiceResult<null>;
};

/** A `CustomDiceApi` whose `list` answers `catalogs` by campaign id (empty when unset) and whose
 *  writes answer what the test scripts (`answers.answer`, `answers.hold`); every call is kept.
 *
 *  Example: `api.catalogs.set(VHARN.id, vharnCatalog()); const release = api.answers.hold('list')` */
export class CustomDiceApiFake implements CustomDiceApi {
  readonly catalogs = new Map<string, CustomDiceCatalogDto>();
  readonly answers = new ScriptedAnswers<Answers>();

  list(campaignId: string): Promise<Answers['list']> {
    return this.answers.reply('list', campaignId, () => ({
      ok: true,
      value: this.catalogs.get(campaignId) ?? { symbols: [], dice: [] },
    }));
  }

  createDie(_campaignId: string, input: CreateCustomDieRequestDto): Promise<Answers['createDie']> {
    return this.answers.reply('createDie', input, () => ({
      ok: true,
      value: { id: FATE_ID, planLocked: false, ...input },
    }));
  }

  updateDie(
    _campaignId: string,
    customDieId: string,
    changes: UpdateCustomDieRequestDto,
  ): Promise<Answers['updateDie']> {
    return this.answers.reply('updateDie', { customDieId, changes }, () => ({
      ok: true,
      value: { ...FATE, ...changes },
    }));
  }

  deleteDie(_campaignId: string, customDieId: string): Promise<Answers['deleteDie']> {
    return this.answers.reply('deleteDie', customDieId, () => ({ ok: true, value: null }));
  }

  createSymbol(
    _campaignId: string,
    input: CreateCustomDieSymbolRequestDto,
  ): Promise<Answers['createSymbol']> {
    return this.answers.reply('createSymbol', input, () => ({
      ok: true,
      value: { id: SUCESSO_ID, ...input },
    }));
  }

  updateSymbol(
    _campaignId: string,
    symbolId: string,
    input: UpdateCustomDieSymbolRequestDto,
  ): Promise<Answers['updateSymbol']> {
    return this.answers.reply('updateSymbol', { symbolId, input }, () => ({
      ok: true,
      value: { id: symbolId, ...input },
    }));
  }

  deleteSymbol(_campaignId: string, symbolId: string): Promise<Answers['deleteSymbol']> {
    return this.answers.reply('deleteSymbol', symbolId, () => ({ ok: true, value: null }));
  }
}

/** `CustomDiceEvents` the test plays: `changed` delivers a catalog to the listeners of that
 *  table, `listening` counts who still listens.
 *
 *  Example: `events.changed(VHARN.id, vharnCatalog())` */
export class CustomDiceEventsFake implements CustomDiceEvents {
  private readonly listeners = new Map<string, Set<CustomDiceCatalogListener>>();

  onChanged(campaignId: string, listener: CustomDiceCatalogListener): Unsubscribe {
    const forTable = this.listeners.get(campaignId) ?? new Set();
    forTable.add(listener);
    this.listeners.set(campaignId, forTable);
    return () => void forTable.delete(listener);
  }

  changed(campaignId: string, catalog: CustomDiceCatalogDto): void {
    for (const listener of this.listeners.get(campaignId) ?? []) listener(catalog);
  }

  listening(campaignId: string): number {
    return this.listeners.get(campaignId)?.size ?? 0;
  }
}
