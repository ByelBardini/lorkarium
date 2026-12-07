import {
  apiErrorDto,
  customDiceCatalogDto,
  customDieDto,
  customDieSymbolDto,
  type CreateCustomDieRequestDto,
  type CreateCustomDieSymbolRequestDto,
  type CustomDiceCatalogDto,
  type CustomDieDto,
  type CustomDieSymbolDto,
  type UpdateCustomDieRequestDto,
  type UpdateCustomDieSymbolRequestDto,
} from '@lorkarium/contracts';
import type { z } from 'zod';
import {
  callApi,
  errorCodeOf,
  parseOk,
  planLimitFailureOf,
  retryAfterOf,
  type ApiCall,
  type PlanLimitFailure,
} from './api-call';
import type { HttpMethod, HttpResponse, HttpTransport } from './http-transport';

export type CustomDiceFailure =
  | Readonly<{ kind: 'rate_limited'; retryAfterSeconds: number }>
  /** `SYMBOL_IN_USE`: the names of the dice whose faces give the symbol. */
  | Readonly<{ kind: 'symbol_in_use'; dice: readonly string[] }>
  | Readonly<{
      kind:
        | 'code_taken'
        | 'invalid_die'
        | 'limit'
        | 'symbol_name_taken'
        | 'symbol_limit'
        | 'invalid_symbol_pair'
        | 'image_not_found'
        | 'not_found'
        | 'forbidden'
        | 'invalid'
        | 'unauthenticated'
        | 'offline'
        | 'unexpected';
    }>
  /** The table owner's plan ran out of custom dice: 403 `PLAN_LIMIT`. */
  | PlanLimitFailure;

export type CustomDiceFailureKind = CustomDiceFailure['kind'];

export type CustomDiceResult<T> =
  Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; failure: CustomDiceFailure }>;

/** The custom dice of one table (`/api/campaigns/:id/custom-dice`): every member reads the
 *  catalog, the masters write it. Every write also reaches the table as `customDice:changed`.
 *  Failures come back as values.
 *
 *  Example: `const result = await customDice.list(campaignId); if (result.ok) result.value.dice` */
export interface CustomDiceApi {
  list(campaignId: string): Promise<CustomDiceResult<CustomDiceCatalogDto>>;
  createDie(
    campaignId: string,
    input: CreateCustomDieRequestDto,
  ): Promise<CustomDiceResult<CustomDieDto>>;
  /** Renames and/or replaces the faces; code and shape are fixed. */
  updateDie(
    campaignId: string,
    customDieId: string,
    changes: UpdateCustomDieRequestDto,
  ): Promise<CustomDiceResult<CustomDieDto>>;
  deleteDie(campaignId: string, customDieId: string): Promise<CustomDiceResult<null>>;
  createSymbol(
    campaignId: string,
    input: CreateCustomDieSymbolRequestDto,
  ): Promise<CustomDiceResult<CustomDieSymbolDto>>;
  /** Replaces the symbol whole (a `PATCH` with the full body). */
  updateSymbol(
    campaignId: string,
    symbolId: string,
    input: UpdateCustomDieSymbolRequestDto,
  ): Promise<CustomDiceResult<CustomDieSymbolDto>>;
  deleteSymbol(campaignId: string, symbolId: string): Promise<CustomDiceResult<null>>;
}

// The catalog's own refusals by code; the rest by status.
const FAILURE_BY_CODE: Readonly<Record<string, CustomDiceFailure>> = {
  CUSTOM_DIE_CODE_TAKEN: { kind: 'code_taken' },
  INVALID_CUSTOM_DIE: { kind: 'invalid_die' },
  CUSTOM_DICE_LIMIT: { kind: 'limit' },
  SYMBOL_NAME_TAKEN: { kind: 'symbol_name_taken' },
  SYMBOL_LIMIT: { kind: 'symbol_limit' },
  INVALID_SYMBOL_PAIR: { kind: 'invalid_symbol_pair' },
  ASSET_NOT_FOUND: { kind: 'image_not_found' },
};

const FAILURE_BY_STATUS: Readonly<Record<number, CustomDiceFailure>> = {
  400: { kind: 'invalid' },
  401: { kind: 'unauthenticated' },
  403: { kind: 'forbidden' },
  404: { kind: 'not_found' },
};

/** `CustomDiceApi` over HTTP: validates every answer by the contracts DTO.
 *
 *  Example: `await new HttpCustomDiceApi(transport).deleteSymbol(campaignId, symbolId)` */
export class HttpCustomDiceApi implements CustomDiceApi {
  constructor(private readonly transport: HttpTransport) {}

  list(campaignId: string): Promise<CustomDiceResult<CustomDiceCatalogDto>> {
    return this.answer('GET', catalogPath(campaignId), customDiceCatalogDto);
  }

  createDie(
    campaignId: string,
    input: CreateCustomDieRequestDto,
  ): Promise<CustomDiceResult<CustomDieDto>> {
    return this.answer('POST', catalogPath(campaignId), customDieDto, input);
  }

  updateDie(
    campaignId: string,
    customDieId: string,
    changes: UpdateCustomDieRequestDto,
  ): Promise<CustomDiceResult<CustomDieDto>> {
    return this.answer('PATCH', diePath(campaignId, customDieId), customDieDto, changes);
  }

  deleteDie(campaignId: string, customDieId: string): Promise<CustomDiceResult<null>> {
    return this.remove(diePath(campaignId, customDieId));
  }

  createSymbol(
    campaignId: string,
    input: CreateCustomDieSymbolRequestDto,
  ): Promise<CustomDiceResult<CustomDieSymbolDto>> {
    return this.answer('POST', symbolsPath(campaignId), customDieSymbolDto, input);
  }

  updateSymbol(
    campaignId: string,
    symbolId: string,
    input: UpdateCustomDieSymbolRequestDto,
  ): Promise<CustomDiceResult<CustomDieSymbolDto>> {
    return this.answer('PATCH', symbolPath(campaignId, symbolId), customDieSymbolDto, input);
  }

  deleteSymbol(campaignId: string, symbolId: string): Promise<CustomDiceResult<null>> {
    return this.remove(symbolPath(campaignId, symbolId));
  }

  private async answer<S extends z.ZodType>(
    method: HttpMethod,
    path: string,
    dto: S,
    body?: unknown,
  ): Promise<CustomDiceResult<z.infer<S>>> {
    const call = await callApi(this.transport, method, path, body);
    if (call.kind !== 'ok') return failed(call);
    return parseOk(dto, call.body, (parsed) => parsed);
  }

  private async remove(path: string): Promise<CustomDiceResult<null>> {
    const call = await callApi(this.transport, 'DELETE', path);
    return call.kind === 'ok' ? { ok: true, value: null } : failed(call);
  }
}

function catalogPath(campaignId: string): string {
  return `/campaigns/${encodeURIComponent(campaignId)}/custom-dice`;
}

function diePath(campaignId: string, customDieId: string): string {
  return `${catalogPath(campaignId)}/${encodeURIComponent(customDieId)}`;
}

function symbolsPath(campaignId: string): string {
  return `${catalogPath(campaignId)}/symbols`;
}

function symbolPath(campaignId: string, symbolId: string): string {
  return `${symbolsPath(campaignId)}/${encodeURIComponent(symbolId)}`;
}

function failed(call: Exclude<ApiCall, { kind: 'ok' }>): CustomDiceResult<never> {
  if (call.kind === 'offline') return { ok: false, failure: { kind: 'offline' } };
  return { ok: false, failure: failureOf(call.response) };
}

function failureOf(response: HttpResponse): CustomDiceFailure {
  if (response.status === 429) {
    return { kind: 'rate_limited', retryAfterSeconds: retryAfterOf(response) };
  }
  const planLimit = planLimitFailureOf(response);
  if (planLimit) return planLimit;
  const code = errorCodeOf(response) ?? '';
  if (code === 'SYMBOL_IN_USE') return { kind: 'symbol_in_use', dice: usedByDiceOf(response) };
  return FAILURE_BY_CODE[code] ?? FAILURE_BY_STATUS[response.status] ?? { kind: 'unexpected' };
}

function usedByDiceOf(response: HttpResponse): readonly string[] {
  const body = apiErrorDto.safeParse(response.body);
  return body.success ? (body.data.usedByDice ?? []) : [];
}
