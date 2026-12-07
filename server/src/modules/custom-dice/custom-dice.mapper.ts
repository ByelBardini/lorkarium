import type {
  CreateCustomDieSymbolRequestDto,
  CustomDiceCatalogDto,
  CustomDieDto,
  CustomDieSymbolDto,
  PlanLimits,
} from '@lorkarium/contracts';
import { PlanLimitsBo } from '../plans/plan-limits.bo';
import type { CustomDieSymbolWrite } from './custom-dice.dao';
import type { CustomDiePo, CustomDieSymbolPo } from './custom-dice.po';

/** Example: `toCustomDieSymbolDto(falhaPo).cancels // sucessoId` */
export function toCustomDieSymbolDto(po: CustomDieSymbolPo): CustomDieSymbolDto {
  return { id: po.id, name: po.name, color: po.color, cancels: po.cancelsSymbolId };
}

/** Example: `await dice.insertSymbol(campaignId, toSymbolWrite(request))` */
export function toSymbolWrite(request: CreateCustomDieSymbolRequestDto): CustomDieSymbolWrite {
  return { name: request.name, color: request.color, cancelsSymbolId: request.cancels };
}

/** Example: `toCustomDieDto(fatePo, false).code // 'F'` */
export function toCustomDieDto(po: CustomDiePo, planLocked: boolean): CustomDieDto {
  const { id, code, name, shape, faces } = po;
  return { id, code, name, shape, faces, planLocked };
}

/** The whole catalog of a table; `dice` oldest first, so a die's index is its plan rank and the
 *  ones past the owner's plan say `planLocked`.
 *
 *  Example: `toCustomDiceCatalogDto(symbols, dice, effectiveLimitsOf(owner))` */
export function toCustomDiceCatalogDto(
  symbols: readonly CustomDieSymbolPo[],
  dice: readonly CustomDiePo[],
  limits: PlanLimits,
): CustomDiceCatalogDto {
  return {
    symbols: symbols.map(toCustomDieSymbolDto),
    dice: dice.map((die, rank) =>
      toCustomDieDto(die, PlanLimitsBo.isReadOnly('customDice', rank, limits)),
    ),
  };
}
