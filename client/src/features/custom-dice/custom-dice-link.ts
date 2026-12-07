import type { CustomDieDto, CustomDieSymbolDto } from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import { UNEXPECTED_MESSAGE } from '@/features/campaigns/campaign-messages';
import { planLimitMessage } from '@/lib/plan-limit-message';
import type { AssetsApi } from '@/services/assets-api';
import type { CustomDiceApi, CustomDiceFailure } from '@/services/custom-dice-api';
import type { CustomDiceStore } from '@/stores/custom-dice-store';

/** What the "Dados da mesa" page needs of its table: the catalog's store (live by
 *  `customDice:changed`), the REST writes, the uploads of the face images, and whether the room
 *  under the page is connected (offline, every command waits).
 *
 *  Example: `<CustomDiceCatalogPage link={{ campaignId, store, api, assets, online: true }} />` */
export type CustomDiceLink = Readonly<{
  campaignId: string;
  store: StoreApi<CustomDiceStore>;
  api: CustomDiceApi;
  assets: AssetsApi;
  online: boolean;
}>;

const MESSAGE: Readonly<Partial<Record<CustomDiceFailure['kind'], string>>> = {
  invalid_die: 'O dado não fecha: confira as faces e os símbolos.',
  limit: 'A mesa chegou ao limite de dados personalizados.',
  symbol_name_taken: 'Já há um símbolo com esse nome nesta mesa.',
  symbol_limit: 'A mesa chegou ao limite de 30 símbolos.',
  invalid_symbol_pair: 'Esse par não fecha: um dos símbolos já anula outro.',
  image_not_found: 'Uma imagem das faces não está mais na mesa. Escolha outra.',
  not_found: 'Esse item não existe mais. A lista já foi atualizada.',
  forbidden: 'Só o mestre muda os dados da mesa.',
  offline: 'Sem conexão. Tente de novo quando ela voltar.',
};

/** The pt-BR sentence of a refusal of the catalog; `subject` names what it is about (the code of
 *  `code_taken`, the symbol of `symbol_in_use`).
 *
 *  Example: `customDiceFailureMessage({ kind: 'code_taken' }, 'F') // 'Já há um dado com o código F nesta mesa.'` */
export function customDiceFailureMessage(failure: CustomDiceFailure, subject = ''): string {
  if (failure.kind === 'code_taken') return `Já há um dado com o código ${subject} nesta mesa.`;
  if (failure.kind === 'plan_limit') return planLimitMessage(failure.planLimit);
  if (failure.kind === 'rate_limited') {
    return `Muitas mudanças seguidas. Tente de novo em ${failure.retryAfterSeconds} s.`;
  }
  if (failure.kind === 'symbol_in_use') {
    const dice = failure.dice.join(', ');
    return `${subject} está nas faces de ${dice}. Tire o símbolo dessas faces antes de excluir.`;
  }
  return MESSAGE[failure.kind] ?? UNEXPECTED_MESSAGE;
}

/** The dice whose name holds `query`, case and accents aside, in the list's order.
 *
 *  Example: `diceMatching(dice, 'lor').map((die) => die.name) // ['Lork']` */
export function diceMatching(
  dice: readonly CustomDieDto[],
  query: string,
): readonly CustomDieDto[] {
  const wanted = foldedOf(query.trim());
  if (wanted === '') return dice;
  return dice.filter((die) => foldedOf(die.name).includes(wanted));
}

function foldedOf(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The names of the symbols the faces of a die give, once each, in the order of the list.
 *
 *  Example: `symbolNamesOf(lork, symbols) // ['Sucesso', 'Falha']` */
export function symbolNamesOf(
  die: CustomDieDto,
  symbols: readonly CustomDieSymbolDto[],
): readonly string[] {
  const used = new Set(
    die.faces
      .flatMap((face) => face.options.flatMap((option) => option.symbols))
      .map((entry) => entry.symbolId),
  );
  return symbols.filter((symbol) => used.has(symbol.id)).map((symbol) => symbol.name);
}
