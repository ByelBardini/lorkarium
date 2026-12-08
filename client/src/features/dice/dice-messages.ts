import {
  SAVED_ROLL_FOLDER_DEPTH_MAX,
  SAVED_ROLL_FOLDERS_MAX,
  SAVED_ROLLS_MAX,
} from '@lorkarium/contracts';
import type { DiceChooseFailure, DiceRollFailure } from '@/services/dice-commands';
import {
  breakdownOf,
  hasCustomResult,
  type PartBreakdown,
  type RolledRoll,
  type SymbolCount,
} from '@/lib/dice-breakdown';
import { planLimitMessage } from '@/lib/plan-limit-message';
import type { SavedRollsFailure } from '@/services/saved-rolls-api';
import type { AdvantageMode } from '@lorkarium/game-core';
import type { DiceRollMode, TrayAdvantageBlock } from '@/lib/dice-tray';
import {
  INVALID_MESSAGE,
  NOT_MEMBER_MESSAGE,
  OFFLINE_MESSAGE,
  UNEXPECTED_MESSAGE,
} from '@/features/campaigns/campaign-messages';

const UNREADABLE_NOTATION = 'Não deu para ler a rolagem. Use algo como 1d20+5.';

// The game-core's notation errors are English sentences that cite the value; the screen speaks
// by category. The order matters: the specific "after '+'" before the generic "a die or a number".
const NOTATION_MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/is empty/, 'Escreva um dado ou um número.'],
  [/has \d+ characters/, 'A rolagem passa de 200 caracteres.'],
  [/Dice roll has \d+ parts/, 'Até 10 peças por rolagem.'],
  [/Dice roll has \d+ dice/, 'Até 1000 dados por rolagem.'],
  [/the number of sides/, 'Faltou o número de faces.'],
  [/a die or a number after/, 'Faltou um dado ou um número depois do sinal.'],
  [/Expected a die or a number/, 'Comece com um dado (como 1d20) ou um número.'],
  [/Expected '\+' or '-'/, 'Separe os termos com + ou -.'],
  [/Expected 'h' or 'l'/, 'Depois do d, use h ou l (como dl1).'],
  [/a target number/, 'Faltou o número do alvo.'],
  [/Dice count/, 'A quantidade de dados vai de 1 a 1000.'],
  [/Dice sides/, 'Os dados têm de 2 a 1000 faces.'],
  [/Keep and drop together/, 'Use manter (k) ou descartar (d), não os dois.'],
  [/^(?:.*: )?Keep \d+/, 'Mantenha de 1 até a quantidade de dados.'],
  [/^(?:.*: )?Drop \d+/, 'Descarte deixando pelo menos um dado.'],
  [/appears twice/, 'Cada modificador vale uma vez só.'],
  [/always explodes/, 'Essa explosão nunca pararia. Use um alvo que nem toda face alcance.'],
  [/Target \d+/, 'O alvo vai de 1 a 1000.'],
  [/out of range/, 'Os números vão de -9999 a 9999.'],
];

// The table's dice: the code goes back into the sentence (`dX`), so it is read apart.
const UNKNOWN_CUSTOM_DIE = /Custom die '([^']+)' does not exist/;

const CUSTOM_NOTATION_MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/Custom die '[^']+' takes no modifier/, 'Dado da mesa não leva modificador.'],
  [
    /Custom die '[^']+' at position \d+ cannot be subtracted/,
    'Dado da mesa não se subtrai: use +.',
  ],
  [/Custom die code '[^']+' at position \d+ has/, 'O código do dado da mesa vai até 8 caracteres.'],
];

/** The refusal of a roll comment past the label's limit (chat and "Fórmula" alike).
 *
 *  Example: `rollCommentTooLongText(40) // 'Comentário da rolagem: até 40 caracteres.'` */
export function rollCommentTooLongText(max: number): string {
  return `Comentário da rolagem: até ${max} caracteres.`;
}

/** A notation error (the game-core's or the server's, in English) in pt-BR, by category.
 *
 *  Example: `notationMessageOf("Expected the number of sides at position 2; got the end of the expression.") // 'Faltou o número de faces.'` */
export function notationMessageOf(message: string): string {
  const unknown = UNKNOWN_CUSTOM_DIE.exec(message)?.[1];
  if (unknown !== undefined) return `A mesa não tem o dado d${unknown}.`;
  const messages = [...CUSTOM_NOTATION_MESSAGES, ...NOTATION_MESSAGES];
  const found = messages.find(([pattern]) => pattern.test(message));
  return found?.[1] ?? UNREADABLE_NOTATION;
}

const COMMON_FAILURES: Readonly<
  Record<
    'forbidden' | 'not_found' | 'invalid' | 'unauthenticated' | 'offline' | 'unexpected',
    string
  >
> = {
  forbidden: 'Quem assiste à mesa não rola dados.',
  not_found: NOT_MEMBER_MESSAGE,
  invalid: INVALID_MESSAGE,
  unauthenticated: 'Sua sessão terminou. Entre de novo para rolar.',
  offline: OFFLINE_MESSAGE,
  unexpected: UNEXPECTED_MESSAGE,
};

/** The refusal of a roll, in pt-BR.
 *
 *  Example: `rollFailureMessage({ kind: 'rate_limited', retryAfterSeconds: 1 }) // 'Muitas rolagens seguidas. Espere 1 s.'` */
export function rollFailureMessage(failure: DiceRollFailure): string {
  if (failure.kind === 'rate_limited') {
    return `Muitas rolagens seguidas. Espere ${failure.retryAfterSeconds} s.`;
  }
  if (failure.kind === 'invalid_expression') return notationMessageOf(failure.message);
  return COMMON_FAILURES[failure.kind];
}

const SAVED_ROLL_FAILURES: Readonly<
  Record<Exclude<SavedRollsFailure['kind'], 'rate_limited' | 'plan_limit'>, string>
> = {
  ...COMMON_FAILURES,
  name_taken: 'Já existe uma rolagem com esse nome.',
  limit: `Você já tem ${SAVED_ROLLS_MAX} rolagens salvas. Apague uma para salvar outra.`,
  invalid_expression: 'Essa rolagem não pode ser salva: confira a notação.',
  not_found: 'Essa rolagem salva não existe mais.',
  folder_name_taken: 'Já existe uma pasta com esse nome.',
  folder_limit: `Você já tem ${SAVED_ROLL_FOLDERS_MAX} pastas. Apague uma para criar outra.`,
  folder_not_found: 'Essa pasta não existe mais.',
  folder_cycle: 'Uma pasta não pode ir para dentro dela mesma.',
  folder_too_deep: `As pastas vão até ${SAVED_ROLL_FOLDER_DEPTH_MAX} níveis.`,
};

/** The refusal of a saved-roll call, in pt-BR.
 *
 *  Example: `savedRollFailureMessage({ kind: 'name_taken' }) // 'Já existe uma rolagem com esse nome.'` */
export function savedRollFailureMessage(failure: SavedRollsFailure): string {
  if (failure.kind === 'plan_limit') return planLimitMessage(failure.planLimit);
  if (failure.kind === 'rate_limited') {
    return `Muitas ações seguidas. Espere ${failure.retryAfterSeconds} s.`;
  }
  return SAVED_ROLL_FAILURES[failure.kind];
}

/** What a saved-roll action leaves under the list: its refusal, or nothing when it worked.
 *
 *  Example: `setProblem(savedRollProblemOf(await saved.remove(id)))` */
export function savedRollProblemOf(
  result: Readonly<{ ok: true } | { ok: false; failure: SavedRollsFailure }>,
): string | null {
  return result.ok ? null : savedRollFailureMessage(result.failure);
}

/** Why "Vantagem" and "Desvantagem" are off, or `null` when there is nothing worth saying (an
 *  empty tray, or a notation whose own error already shows).
 *
 *  Example: `advantageHintOf('modified') // 'O primeiro dado já tem modificador…'` */
export function advantageHintOf(block: TrayAdvantageBlock | null): string | null {
  if (block === 'modified') {
    return 'O primeiro dado já tem modificador (k, d, !, r ou sucesso): vantagem não se aplica.';
  }
  if (block === 'too-many-dice') return 'Dados demais para somar mais um.';
  return null;
}

const MODE_HINTS: Readonly<Record<AdvantageMode, string>> = {
  advantage: 'Rola um dado a mais e fica com o maior.',
  disadvantage: 'Rola um dado a mais e fica com o menor.',
};

/** What the chosen mode does to the roll, under the segments; `null` for a plain roll.
 *
 *  Example: `modeHintOf('advantage') // 'Rola um dado a mais e fica com o maior.'` */
export function modeHintOf(mode: DiceRollMode): string | null {
  return mode === 'normal' ? null : MODE_HINTS[mode];
}

/** The notice of a masters-only roll to those who may not see it.
 *
 *  Example: `secretRollText('Bia') // 'Bia rolou em segredo.'` */
export function secretRollText(name: string): string {
  return `${name} rolou em segredo.`;
}

/** What the screen reader hears when a roll reveals: the total, or the roll's `rollResultText`.
 *
 *  Example: `revealAnnouncement('Bia', 22, 'Acerto') // 'Bia rolou 22 (Acerto).'` */
export function revealAnnouncement(
  name: string,
  result: number | string,
  label: string | null,
): string {
  return label === null ? `${name} rolou ${result}.` : `${name} rolou ${result} (${label}).`;
}

/** Who rolled when the roster no longer has them. */
export const UNKNOWN_ROLLER = 'Alguém';

const CHOICE_FAILURES: Readonly<Record<DiceChooseFailure['kind'], string>> = {
  roll_choice_expired: 'O tempo para escolher acabou. A rolagem fica sem as mistas.',
  roll_already_chosen: 'Essa rolagem já foi escolhida.',
  forbidden: 'Só quem rolou ou o mestre escolhe as faces.',
  invalid: 'Essa escolha não vale para esta rolagem. Escolha de novo.',
  unauthenticated: 'Sua sessão terminou. Entre de novo para escolher.',
  offline: 'Sem conexão. Tente de novo.',
  unexpected: 'Não deu para enviar a escolha. Tente de novo.',
};

/** The refusal of a mixed-face choice, in pt-BR.
 *
 *  Example: `choiceFailureMessage({ kind: 'roll_already_chosen' }) // 'Essa rolagem já foi escolhida.'` */
export function choiceFailureMessage(failure: DiceChooseFailure): string {
  return CHOICE_FAILURES[failure.kind];
}

/** The row of a roll whose mixed faces were never picked in time. */
export const CHOICE_EXPIRED_TEXT = 'Sem escolha: o tempo acabou. As mistas não contam.';

/** The mixed faces still waiting for a pick, beside the count.
 *
 *  Example: `pendingChoiceText(2) // '+ 2 à escolha'` */
export function pendingChoiceText(pending: number): string {
  return `+ ${pending} à escolha`;
}

/** A number with its sign, the minus typographic: "+3", "−2", "0".
 *
 *  Example: `signedText(-2) // '−2'` */
export function signedText(value: number): string {
  if (value === 0) return '0';
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/** Where a total of the table's dice came from, when the part has a modifier.
 *
 *  Example: `valueBreakdownText(3, 1) // '+2 nos dados, +1 de modificador'` */
export function valueBreakdownText(total: number, modifier: number): string {
  return `${signedText(total - modifier)} nos dados, ${signedText(modifier)} de modificador`;
}

/** The raw count beside the net one: a pair that cancels reads as a subtraction.
 *
 *  Example: `rawCountText([{ symbol: sucesso, count: 3 }, { symbol: falha, count: 1 }]) // '3 Sucesso − 1 Falha'` */
export function rawCountText(raw: readonly SymbolCount[]): string {
  const used = new Set<string>();
  const texts = raw.flatMap((entry) => {
    if (used.has(entry.symbol.id)) return [];
    used.add(entry.symbol.id);
    const partner = raw.find((other) => other.symbol.id === entry.symbol.cancels);
    if (partner === undefined || used.has(partner.symbol.id)) return [countText(entry)];
    used.add(partner.symbol.id);
    return [`${countText(entry)} − ${countText(partner)}`];
  });
  return texts.join(', ');
}

/** The result of a roll in words: the total, or with the table's dice the net count by symbol
 *  (and the mixed faces still open); a part of only values says its signed total.
 *
 *  Example: `rollResultText(lorkRolled()) // '2 Sucesso, 1 à escolha'` */
export function rollResultText(roll: RolledRoll): string {
  if (!hasCustomResult(roll)) return `${roll.total}`;
  return breakdownOf(roll).parts.flatMap(partResultTexts).join(', ');
}

function partResultTexts(part: PartBreakdown): string[] {
  const custom = part.custom;
  if (custom === null) return [`${part.total}`];
  const texts = custom.results.map(countText);
  if (custom.results.length === 0 || part.total !== 0) texts.push(signedText(part.total));
  if (custom.pending > 0) texts.push(`${custom.pending} à escolha`);
  return texts;
}

function countText({ symbol, count }: SymbolCount): string {
  return `${count} ${symbol.name}`;
}
