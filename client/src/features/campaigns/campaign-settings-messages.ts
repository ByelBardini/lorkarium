import {
  INITIATIVE_FORMULA_MAX_LENGTH,
  CAMPAIGN_DESCRIPTION_MAX_LENGTH,
  CAMPAIGN_LABEL_MAX_LENGTH,
  CAMPAIGN_NAME_MAX_LENGTH,
  CAMPAIGN_PASSWORD_MAX_LENGTH,
  CAMPAIGN_PASSWORD_MIN_LENGTH,
} from '@lorkarium/contracts';
import { DiceNotationError } from '@lorkarium/game-core';
import { notationMessageOf } from '@/features/dice/dice-messages';

/** The words of "Permissões dos jogadores": each switch, the line under it and the hint of the section. */
export const PLAYER_TOKEN_RIGHTS_TEXT = {
  create: 'Jogadores criam e editam tokens',
  createHint: 'Os tokens criados ficam sob controle de quem criou.',
  remove: 'Jogadores excluem os próprios tokens',
  removeHint: 'Só os tokens que a própria pessoa criou.',
  hint: 'Valem para todo jogador; espectador nunca cria nem exclui.',
} as const;

/** The words of the initiative card of "Permissões dos jogadores". */
export const INITIATIVE_RULES_TEXT = {
  roll: 'Jogadores rolam a própria iniciativa',
  rollHint: 'Ao iniciar o combate, cada jogador rola a dele; a vez só começa quando você mandar.',
  formula: 'Fórmula de iniciativa',
  formulaHint: 'O jogador soma o modificador dele a ela: 1d20 + 5+1d6.',
  serverRefused: 'A mesa recusou essa fórmula. Confira a notação, por exemplo 1d20.',
} as const;

/** The text fields of the settings tab the `updateCampaignRequestDto` can refuse. */
export type SettingsField = 'name' | 'system' | 'description' | 'password';

/** The message under a settings field the DTO refused, from what was typed in it; limits come
 *  from contracts.
 *
 *  Example: `settingsFieldMessage('name', '  ') // 'Informe o nome da mesa.'` */
export function settingsFieldMessage(field: SettingsField, typed: string): string {
  if (field === 'name') {
    return typed.trim() === ''
      ? 'Informe o nome da mesa.'
      : `O nome pode ter no máximo ${CAMPAIGN_NAME_MAX_LENGTH} caracteres.`;
  }
  if (field === 'password') return passwordMessage(typed);
  if (field === 'description') {
    return `A descrição pode ter no máximo ${CAMPAIGN_DESCRIPTION_MAX_LENGTH} caracteres.`;
  }
  return `Use no máximo ${CAMPAIGN_LABEL_MAX_LENGTH} caracteres.`;
}

function passwordMessage(typed: string): string {
  if (typed === '') return 'Informe a senha da mesa.';
  return typed.length < CAMPAIGN_PASSWORD_MIN_LENGTH
    ? `A senha precisa de pelo menos ${CAMPAIGN_PASSWORD_MIN_LENGTH} caracteres.`
    : `A senha pode ter no máximo ${CAMPAIGN_PASSWORD_MAX_LENGTH} caracteres.`;
}

/** Why the table's initiative formula was refused (`requireInitiativeFormula`), in pt-BR.
 *
 *  Example: `initiativeFormulaMessage(error) // 'Fórmula ilegível: Faltou o número de faces.'` */
export function initiativeFormulaMessage(error: unknown): string {
  if (!(error instanceof DiceNotationError)) throw error;
  if (/uses a table die/.test(error.message)) {
    return 'A fórmula de iniciativa só leva dados numerados e números: nada de dado da mesa.';
  }
  if (/characters: expected at most/.test(error.message)) {
    return `A fórmula pode ter no máximo ${INITIATIVE_FORMULA_MAX_LENGTH} caracteres.`;
  }
  return `Fórmula ilegível: ${notationMessageOf(error.message)}`;
}
