import {
  createCustomDieRequestDto,
  createCustomDieSymbolRequestDto,
  customDieParamsDto,
  customDieSymbolParamsDto,
  updateCustomDieRequestDto,
  updateCustomDieSymbolRequestDto,
  type ApiErrorDto,
  type CustomDiceCatalogDto,
  type CustomDieDto,
  type CustomDieSymbolDto,
} from '@lorkarium/contracts';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { invalidBodyError } from '../../lib/invalid-body';
import { AssetError } from '../assets/assets.error';
import { CampaignError, CampaignNotFoundError } from '../campaigns/campaigns.error';
import { withPlanLimitReply } from '../plans/plan-limit-response';
import {
  CustomDiceError,
  CustomDieNotFoundError,
  SymbolInUseError,
  SymbolNotFoundError,
  type CustomDiceErrorCode,
} from './custom-dice.error';
import type { CustomDiceRequester, CustomDiceService } from './custom-dice.service';

const CATALOG_URL = '/campaigns/:campaignId/custom-dice';
const DIE_URL = `${CATALOG_URL}/:customDieId`;
const SYMBOLS_URL = `${CATALOG_URL}/symbols`;
const SYMBOL_URL = `${SYMBOLS_URL}/:symbolId`;

type CustomDiceReply = Readonly<{ status: number; body: ApiErrorDto }>;

const STATUS_BY_CODE: Readonly<Record<CustomDiceErrorCode, number>> = {
  CUSTOM_DIE_NOT_FOUND: 404,
  CUSTOM_DIE_CODE_TAKEN: 409,
  INVALID_CUSTOM_DIE: 400,
  CUSTOM_DICE_LIMIT: 400,
  SYMBOL_NOT_FOUND: 404,
  SYMBOL_NAME_TAKEN: 409,
  SYMBOL_LIMIT: 400,
  SYMBOL_IN_USE: 409,
  INVALID_SYMBOL_PAIR: 400,
};

// Public text only where the internal message cites the table; the domain's own messages of a
// refused die or pair cite only the values sent.
const PUBLIC_MESSAGE: Readonly<Partial<Record<CustomDiceErrorCode, string>>> = {
  CUSTOM_DIE_NOT_FOUND: 'Custom die not found',
  CUSTOM_DIE_CODE_TAKEN: 'A die of this table already has this code',
  SYMBOL_NOT_FOUND: 'Symbol not found',
  SYMBOL_NAME_TAKEN: 'A symbol of this table already has this name',
  SYMBOL_IN_USE: 'Dice of this table still give this symbol',
};

/** HTTP edge of the custom dice of a table (§2.6): every member reads, a master writes; every
 *  route needs a session and acts as the session's user, on the route's table.
 *
 *  Example: `app.register(customDiceRoutes(service), { prefix: '/api' })` */
export function customDiceRoutes(
  service: CustomDiceService,
): (app: FastifyInstance) => Promise<void> {
  return async (app: FastifyInstance): Promise<void> => {
    app.setErrorHandler(withPlanLimitReply(replyWithApiError));
    registerDieRoutes(app, service);
    registerSymbolRoutes(app, service);
  };
}

function registerDieRoutes(app: FastifyInstance, service: CustomDiceService): void {
  const { requireAuth } = app.authGuards;
  app.get(CATALOG_URL, { preHandler: requireAuth }, async (request) => {
    return (await service.catalog(requesterOf(app, request))) satisfies CustomDiceCatalogDto;
  });
  app.post(CATALOG_URL, { preHandler: requireAuth }, async (request, reply) => {
    const requester = requesterOf(app, request);
    const input = createCustomDieRequestDto.parse(request.body);
    const die = await service.createDie(requester, input);
    return reply.code(201).send(die satisfies CustomDieDto);
  });
  app.patch(DIE_URL, { preHandler: requireAuth }, async (request) => {
    const requester = requesterOf(app, request);
    const changes = updateCustomDieRequestDto.parse(request.body);
    const dieId = dieIdOf(request, requester);
    return (await service.updateDie(requester, dieId, changes)) satisfies CustomDieDto;
  });
  app.delete(DIE_URL, { preHandler: requireAuth }, async (request, reply) => {
    const requester = requesterOf(app, request);
    await service.deleteDie(requester, dieIdOf(request, requester));
    return reply.code(204).send();
  });
}

function registerSymbolRoutes(app: FastifyInstance, service: CustomDiceService): void {
  const { requireAuth } = app.authGuards;
  app.post(SYMBOLS_URL, { preHandler: requireAuth }, async (request, reply) => {
    const requester = requesterOf(app, request);
    const input = createCustomDieSymbolRequestDto.parse(request.body);
    const symbol = await service.createSymbol(requester, input);
    return reply.code(201).send(symbol satisfies CustomDieSymbolDto);
  });
  app.patch(SYMBOL_URL, { preHandler: requireAuth }, async (request) => {
    const requester = requesterOf(app, request);
    const input = updateCustomDieSymbolRequestDto.parse(request.body);
    const symbolId = symbolIdOf(request, requester);
    return (await service.updateSymbol(requester, symbolId, input)) satisfies CustomDieSymbolDto;
  });
  app.delete(SYMBOL_URL, { preHandler: requireAuth }, async (request, reply) => {
    const requester = requesterOf(app, request);
    await service.deleteSymbol(requester, symbolIdOf(request, requester));
    return reply.code(204).send();
  });
}

// A malformed id finds nothing, exactly like an id of another table (critério 14).
function requesterOf(app: FastifyInstance, request: FastifyRequest): CustomDiceRequester {
  const userId = app.authGuards.userOf(request).id;
  const { campaignId } = request.params as Readonly<Record<string, unknown>>;
  const parsed = customDieParamsDto.shape.campaignId.safeParse(campaignId);
  if (parsed.success) return { userId, campaignId: parsed.data };
  throw new CampaignNotFoundError({ campaignId: String(campaignId), userId });
}

function dieIdOf(request: FastifyRequest, requester: CustomDiceRequester): string {
  const { customDieId } = request.params as Readonly<Record<string, unknown>>;
  const parsed = customDieParamsDto.shape.customDieId.safeParse(customDieId);
  if (parsed.success) return parsed.data;
  throw new CustomDieNotFoundError(requester.campaignId, String(customDieId));
}

function symbolIdOf(request: FastifyRequest, requester: CustomDiceRequester): string {
  const { symbolId } = request.params as Readonly<Record<string, unknown>>;
  const parsed = customDieSymbolParamsDto.shape.symbolId.safeParse(symbolId);
  if (parsed.success) return parsed.data;
  throw new SymbolNotFoundError(requester.campaignId, String(symbolId));
}

function customDiceBody(error: CustomDiceError): ApiErrorDto {
  const message = PUBLIC_MESSAGE[error.code] ?? error.message;
  if (!(error instanceof SymbolInUseError)) return { code: error.code, message };
  return { code: error.code, message, usedByDice: [...error.dieNames] };
}

function domainReplyOf(error: unknown): CustomDiceReply | null {
  if (error instanceof CustomDiceError) {
    return { status: STATUS_BY_CODE[error.code], body: customDiceBody(error) };
  }
  if (error instanceof AssetError) {
    return { status: 404, body: { code: error.code, message: 'Image not found' } };
  }
  if (error instanceof CampaignError && error.code === 'CAMPAIGN_NOT_FOUND') {
    return { status: 404, body: { code: error.code, message: 'Campaign not found' } };
  }
  if (error instanceof CampaignError && error.code === 'FORBIDDEN') {
    const message = 'Your role at this table does not allow it';
    return { status: 403, body: { code: error.code, message } };
  }
  return null;
}

async function replyWithApiError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const domain = domainReplyOf(error);
  if (domain) return reply.code(domain.status).send(domain.body);
  if (error instanceof ZodError) return reply.code(400).send(invalidBodyError(error));
  if (error.statusCode !== undefined && error.statusCode < 500) {
    return reply
      .code(error.statusCode)
      .send({ code: error.code, message: error.message } satisfies ApiErrorDto);
  }
  request.log.error({ err: error }, 'unexpected error in the custom dice module');
  return reply
    .code(500)
    .send({ code: 'INTERNAL_ERROR', message: 'Unexpected server error' } satisfies ApiErrorDto);
}
