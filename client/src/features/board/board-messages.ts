import {
  DiceNotationError,
  INITIATIVE_MODIFIER_MAX_LENGTH,
  type StackMove,
} from '@lorkarium/game-core';
import type { RoomTab } from '@/stores/room-layout-store';
import {
  TOKEN_PATROLS_RUNNING_MAX,
  TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX,
  TOKENS_PER_SCENE_MAX,
  type CampaignRoleDto,
  type TokenLayerDto,
} from '@lorkarium/contracts';
import {
  NOT_MEMBER_MESSAGE,
  OFFLINE_MESSAGE,
  UNEXPECTED_MESSAGE,
} from '@/features/campaigns/campaign-messages';
import { notationMessageOf } from '@/features/dice/dice-messages';
import { cellsText, positionText } from '@/lib/cells-text';
import { facingLabel } from '@/lib/facing-label';
import { planLimitMessage } from '@/lib/plan-limit-message';
import type { BoardFailureCode } from '@/services/board-command-sender';
import type { BoardCommandFailure } from '@/services/table-board-commands';
import type { BoardStatus } from '@/stores/board-store';
import type { TablePresenceState } from '@/stores/table-presence-store';

export const BOARD_LOAD_FAILED = 'Não deu para carregar o tabuleiro.';
/** A player in the dark with no token that sees: only their own tokens show. */
export const NO_EYES = 'Nenhum token seu está nesta cena.';
/** A spectator in the dark with no player token on the scene: nobody's eyes to look through. */
export const NO_PLAYER_EYES = 'Nenhum token de jogador nesta cena.';
/** The master's preview with no selected token that sees. */
export const PREVIEW_BLIND = 'Selecione um token para ver como ele.';
/** The badge of the room for whoever only watches. */
export const SPECTATOR_BADGE = 'Espectador';

const ROLE_CHANGED_NOTICE: Readonly<Record<CampaignRoleDto, string>> = {
  master: 'Agora você é mestre desta mesa.',
  player: 'Agora você é jogador nesta mesa.',
  spectator: 'Agora você assiste a esta mesa.',
};

/** What the status line says when someone changed this viewer's role with the table open.
 *
 *  Example: `roleChangedNotice('spectator') // 'Agora você assiste a esta mesa.'` */
export function roleChangedNotice(role: CampaignRoleDto): string {
  return ROLE_CHANGED_NOTICE[role];
}

const OUT_OF_SCENE_TEXT = 'Fora da cena.';
const STALE_UNDO_TEXT = 'Alguém mexeu nisso depois; não dá para desfazer.';

/** What the status line says about the connection and the board while they are not live.
 *  Once the board is ready the line belongs to tool hints and refusals.
 *
 *  Example: `connectionStatusLine('live', 'loading') // 'Carregando o tabuleiro…'` */
export function connectionStatusLine(
  presence: TablePresenceState['status'],
  board: BoardStatus,
): string {
  if (presence === 'connecting') return 'Conectando à mesa…';
  if (presence === 'reconnecting') return 'Reconectando…';
  if (presence === 'live' && board === 'loading') return 'Carregando o tabuleiro…';
  return '';
}

const COMMAND_FAILURE_MESSAGE: Readonly<Record<BoardFailureCode, string>> = {
  forbidden: 'Só o mestre pode fazer isso.',
  not_found: NOT_MEMBER_MESSAGE,
  scene_not_found: 'Esse grid não está mais aberto pra você.',
  token_not_found: 'Isso não está mais na mesa.',
  token_limit: `A cena já tem o máximo de ${TOKENS_PER_SCENE_MAX} tokens.`,
  token_blocker_limit: `A cena já tem o máximo de ${TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX} tokens que bloqueiam a visão.`,
  token_patrol_not_found: 'Desenhe uma patrulha primeiro.',
  invalid_token_patrol: 'A rota precisa sair da casa do token.',
  token_patrol_limit: `Este grid já tem ${TOKEN_PATROLS_RUNNING_MAX} patrulhas ligadas.`,
  turn_changed: 'A vez já passou.',
  combat_active: 'Já há um combate nesta cena.',
  combat_inactive: 'Não há combate nesta cena.',
  initiative_already_set: 'Essa iniciativa já foi rolada.',
  invalid_initiative: 'O total da iniciativa passou de ±999.',
  rolling_initiative: 'A mesa ainda está rolando iniciativa.',
  initiative_phase_over: 'A rodada 1 já começou.',
  invalid_dice_expression: 'Modificador ilegível: confira a notação, por exemplo 5+1d6.',
  cycle_not_found: 'Esse ciclo ou fase não existe mais.',
  cycle_limit: 'Esta mesa já tem 20 ciclos.',
  cycle_not_active: 'Este ciclo não está no combate.',
  cycle_member_not_player: 'Só jogadores da mesa podem ver ou escolher um ciclo.',
  cycle_holder_not_found: 'Esse personagem ou token não está nesta mesa.',
  name_taken: 'Já há uma condição com esse nome.',
  exploration_off: 'Esta cena não lembra o que foi visto.',
  invalid_stacks: 'Essa condição não acumula tanto.',
  out_of_scene: OUT_OF_SCENE_TEXT,
  drawing_not_found: 'Esse desenho não está mais na mesa.',
  drawing_limit: 'A cena já tem desenhos demais. Apague alguns antes.',
  effect_area_not_found: 'Essa área não está mais na mesa.',
  effect_area_limit: 'A cena já tem áreas demais. Apague algumas antes.',
  wall_not_found: 'Essa parede não está mais na mesa.',
  wall_limit: 'A cena já tem paredes demais. Apague algumas antes.',
  invalid_door: 'Só parede reta vira porta.',
  door_locked: 'A porta está trancada.',
  wall_blocked: 'Uma parede bloqueia o caminho.',
  light_not_found: 'Essa luz não está mais na mesa.',
  light_limit: 'A cena já tem luzes demais. Apague algumas antes.',
  portal_not_found: 'Esse portal não está mais na mesa.',
  portal_limit: 'O grid já tem portais demais. Apague algum antes.',
  not_on_portal: 'Para atravessar, o token precisa estar no portal.',
  portal_ends_overlap: 'Os dois lados do portal não podem ocupar a mesma casa.',
  member_not_found: 'Essa pessoa não está mais na mesa.',
  character_not_found: 'Esse personagem não está mais na mesa.',
  sheet_not_found: 'Essa ficha não existe mais.',
  character_already_placed: 'Esse personagem já tem um token neste grid.',
  token_not_linked: 'Esse token não está ligado a um personagem.',
  no_free_cells: 'Não há casas livres neste grid.',
  stale_undo: STALE_UNDO_TEXT,
  asset_not_found: 'Essa imagem não está mais na mesa.',
  invalid: 'Confira os campos e tente de novo.',
  rate_limited: 'Muitas ações seguidas. Espere um instante.',
  unauthenticated: 'Sua sessão terminou. Entre de novo.',
  offline: OFFLINE_MESSAGE,
  unexpected: UNEXPECTED_MESSAGE,
};

export const DISCONNECTED_COMMAND = 'Sem conexão. Aguarde reconectar.';

/** An erase that waits for nothing: there is no queue, so it says the table is coming back. */
export const RECONNECTING_TABLE = 'Sem conexão com a mesa. Reconectando…';

/** Why the server refused "Apagar o que foi visto": "not allowed" means only the master erases.
 *
 *  Example: `eraseExploredFailureMessage('forbidden') // 'Só o mestre pode apagar o que foi visto.'` */
export function eraseExploredFailureMessage(failure: BoardCommandFailure): string {
  if (failure === 'forbidden') return 'Só o mestre pode apagar o que foi visto.';
  return boardCommandFailureMessage(failure);
}

/** "Adicionar jogadores" with the middle of the view off the grid. */
export const VIEW_OFF_GRID = 'Traga o grid para a vista primeiro.';

const PEOPLE = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });

/** What the status line says once "Adicionar jogadores" was confirmed: who was skipped for having
 *  no token yet, or that everyone was already there; nothing when the tokens simply arrive.
 *
 *  Example: `addPlayersNotice({ created: 2, skipped: ['Davi'] }) // 'Davi ainda não tem token.'` */
export function addPlayersNotice({
  created,
  skipped,
}: Readonly<{ created: number; skipped: readonly string[] }>): string | null {
  if (skipped.length === 1) return `${PEOPLE.format(skipped)} ainda não tem token.`;
  if (skipped.length > 1) return `${PEOPLE.format(skipped)} ainda não têm token.`;
  return created === 0 ? 'Os jogadores já estão neste grid.' : null;
}

/** What the status line says once an area of effect was stretched or turned by its handles.
 *
 *  Example: `effectAreaReshapedAnnouncement('Cone diagonal', '4 casas · 6 m') // 'Cone diagonal agora tem 4 casas · 6 m.'` */
export function effectAreaReshapedAnnouncement(kind: string, size: string): string {
  return `${kind} agora tem ${size}.`;
}

/** Why the server refused a board command, as the person reads it (a plan refusal names the
 *  ceiling and the plan that frees more).
 *
 *  Example: `boardCommandFailureMessage('forbidden') // 'Só o mestre pode fazer isso.'` */
export function boardCommandFailureMessage(failure: BoardCommandFailure): string {
  if (typeof failure === 'object') return planLimitMessage(failure.planLimit);
  return COMMAND_FAILURE_MESSAGE[failure];
}

/** Why the server refused a command on a token: "not allowed" means the token is not yours.
 *
 *  Example: `tokenCommandFailureMessage('forbidden') // 'Esse token não é seu.'` */
export function tokenCommandFailureMessage(failure: BoardCommandFailure): string {
  return failure === 'forbidden' ? NOT_YOUR_TOKEN : boardCommandFailureMessage(failure);
}

/** Why the server refused a crossing: "no free cells" is about the exit, not the whole grid.
 *
 *  Example: `portalCrossFailureMessage('no_free_cells') // 'Não há casa livre na saída. Espere alguém sair e tente de novo.'` */
export function portalCrossFailureMessage(failure: BoardCommandFailure): string {
  if (failure === 'no_free_cells') {
    return 'Não há casa livre na saída. Espere alguém sair e tente de novo.';
  }
  return tokenCommandFailureMessage(failure);
}

/** Why an initiative roll was refused; the bucket's refusal says how long to wait when the
 *  server told it.
 *
 *  Example: `initiativeRollFailureMessage('rate_limited', 2) // 'Muitas rolagens seguidas. Tente de novo em 2 s.'` */
export function initiativeRollFailureMessage(
  failure: BoardCommandFailure,
  retryAfterSeconds?: number,
): string {
  if (failure !== 'rate_limited' || !retryAfterSeconds) return tokenCommandFailureMessage(failure);
  return `Muitas rolagens seguidas. Tente de novo em ${retryAfterSeconds} s.`;
}

/** "Rolar NPCs" refused, said next to the button.
 *
 *  Example: `npcRollFailureMessage('rate_limited', 2) // 'Não deu para rolar os NPCs: muitas rolagens seguidas. Tente de novo em 2 s.'` */
export function npcRollFailureMessage(
  failure: BoardCommandFailure,
  retryAfterSeconds?: number,
): string {
  const reason = initiativeRollFailureMessage(failure, retryAfterSeconds);
  return `Não deu para rolar os NPCs: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
}

/** Why the modifier of an initiative roll was refused before sending (`initiativeExpressionOf`).
 *
 *  Example: `initiativeModifierMessage(error) // 'Modificador ilegível: Faltou o número de faces.'` */
export function initiativeModifierMessage(error: unknown): string {
  if (!(error instanceof DiceNotationError)) throw error;
  if (/uses a table die/.test(error.message)) {
    return 'O modificador só leva dados numerados e números: nada de dado da mesa.';
  }
  if (/characters: expected at most/.test(error.message)) {
    return `O modificador pode ter no máximo ${INITIATIVE_MODIFIER_MAX_LENGTH} caracteres.`;
  }
  return `Modificador ilegível: ${notationMessageOf(error.message)}`;
}

/** Cells are announced from 1, as a person counts them. */
function cellWords(col: number, row: number): string {
  return `coluna ${positionText(col + 1)}, linha ${positionText(row + 1)}`;
}

/** Example: `selectedAnnouncement('Kael', 7, 5) // 'Kael selecionado, coluna 8, linha 6'` */
export function selectedAnnouncement(name: string, col: number, row: number): string {
  return `${name} selecionado, ${cellWords(col, row)}`;
}

/** The name on a ping whose author is not in the roster (left the table meanwhile). */
export const PING_SOMEONE = 'Alguém';

/** A ping in fractional cells, announced by the cell it falls in.
 *
 *  Example: `pingAnnouncement('Bia', 5.5, 2.2) // 'Bia marcou um ponto (coluna 6, linha 3).'` */
export function pingAnnouncement(name: string, x: number, y: number): string {
  return `${name} marcou um ponto (${cellWords(Math.floor(x), Math.floor(y))}).`;
}

/** Example: `movedAnnouncement('Kael', 8, 5) // 'Kael foi para a coluna 9, linha 6'` */
export function movedAnnouncement(name: string, col: number, row: number): string {
  return `${name} foi para a ${cellWords(col, row)}`;
}

/** Example: `groupMovedAnnouncement(3) // "3 tokens andaram uma casa."` */
export function groupMovedAnnouncement(count: number): string {
  return `${count} tokens andaram uma casa.`;
}

/** Example: `tokensMovedAnnouncement(2) // "2 tokens foram movidos."` */
export function tokensMovedAnnouncement(count: number): string {
  return `${count} tokens foram movidos.`;
}

/** Example: `facedAnnouncement('Kael', 45) // 'Kael olha para o sudoeste.'` */
export function facedAnnouncement(name: string, facing: number): string {
  return `${name} olha para o ${facingLabel(facing)}.`;
}

/** Example: `resizedAnnouncement('Kael', { width: 2, height: 1.5 }) // 'Kael agora ocupa 2 × 1,5 casas.'` */
export function resizedAnnouncement(
  name: string,
  size: Readonly<{ width: number; height: number }>,
): string {
  return `${name} agora ocupa ${cellsText(size.width)} × ${cellsText(size.height)} casas.`;
}

/** Example: `groupTurnedAnnouncement(2) // "2 tokens giraram."` */
export function groupTurnedAnnouncement(count: number): string {
  return `${count} tokens giraram.`;
}

/** Example: `copiedAnnouncement(3) // "3 itens copiados."` */
export function copiedAnnouncement(count: number): string {
  return count === 1 ? '1 item copiado.' : `${count} itens copiados.`;
}

/** Ctrl+V with tokens by someone who may not create them (a player without the create setting). */
export const PASTE_TOKENS_REFUSED =
  'Você não pode criar tokens nesta mesa; eles ficaram fora da colagem.';
/** Ctrl+Z/Y on a token step this user may no longer take (the master turned a key off). */
export const EDIT_SKIPPED = 'Você não tem mais permissão para essa ação; ela saiu do desfazer.';
export const NOT_YOUR_TOKEN = 'Esse token não é seu.';
export const OUT_OF_SCENE = OUT_OF_SCENE_TEXT;

/** The token menu's group of what changes how the token is drawn. */
export const LOOK_GROUP_TITLE = 'Aparência';
/** The master's token menu group that moves the targets to a layer. */
export const LAYER_GROUP_TITLE = 'Camada';

/** The three layers as the toolbar and the token menu's "Camada ▸" name them. */
export const LAYER_LABEL: Readonly<Record<TokenLayerDto, string>> = {
  tokens: 'Tokens',
  objects: 'Objetos',
  background: 'Fundo',
};

/** The token menu's group that changes which token is over which. */
export const ORDER_GROUP_TITLE = 'Ordem';

/** The four moves as the token menu's "Ordem ▸" names them. */
export const STACK_MOVE_LABEL: Readonly<Record<StackMove, string>> = {
  front: 'Trazer para a frente',
  up: 'Subir um nível',
  down: 'Descer um nível',
  back: 'Enviar para trás',
};

const RESTACKED_ONE: Readonly<Record<StackMove, string>> = {
  front: 'trazido para a frente',
  up: 'subiu um nível',
  down: 'desceu um nível',
  back: 'enviado para trás',
};

const RESTACKED_MANY: Readonly<Record<StackMove, string>> = {
  front: 'trazidos para a frente',
  up: 'subiram um nível',
  down: 'desceram um nível',
  back: 'enviados para trás',
};

/** A confirmed restack by key: the name for one token, the count for several.
 *
 *  Example: `restackedAnnouncement(['Kael'], 'back') // 'Kael enviado para trás.'` */
export function restackedAnnouncement(names: readonly string[], move: StackMove): string {
  const [only] = names;
  if (names.length === 1) return `${only} ${RESTACKED_ONE[move]}.`;
  return `${names.length} tokens ${RESTACKED_MANY[move]}.`;
}

/** PgUp or PgDn with no overlapping token to go over or under. */
export const NOTHING_TO_PASS = 'Nada para passar.';

/** What a deletion from the board cannot do: come back. */
export const DELETE_CANNOT_UNDO = 'Isso não tem volta.';
export const TOO_MANY_TO_DELETE = 'Selecione até 64 tokens para excluir.';

/** The selected tokens a player's Delete leaves alone (not hers).
 *
 *  Example: `keptTokensNotice(2) // '2 tokens que não são seus ficam.'` */
export function keptTokensNotice(count: number): string {
  return count === 1 ? '1 token que não é seu fica.' : `${count} tokens que não são seus ficam.`;
}

/** How many of each piece a Delete with tokens takes away. */
export type DeletionCounts = Readonly<{
  tokenNames: readonly string[];
  drawings: number;
  areas: number;
  walls: number;
}>;

/** The question of the Delete dialog: "Excluir Goblin?" for one token alone, otherwise the
 *  counts ("Excluir 2 tokens e 1 desenho?").
 *
 *  Example: `deleteSelectionQuestion({ tokenNames: ['Goblin'], drawings: 0, areas: 0, walls: 0 })` */
export function deleteSelectionQuestion(counts: DeletionCounts): string {
  const { tokenNames, drawings, areas, walls } = counts;
  const [only] = tokenNames;
  if (only !== undefined && tokenNames.length === 1 && drawings + areas + walls === 0) {
    return `Excluir ${only}?`;
  }
  const parts = [
    countOf(tokenNames.length, 'token', 'tokens'),
    countOf(drawings, 'desenho', 'desenhos'),
    countOf(areas, 'área', 'áreas'),
    countOf(walls, 'parede', 'paredes'),
  ].filter((part): part is string => part !== null);
  const last = parts.pop();
  return parts.length === 0 ? `Excluir ${last}?` : `Excluir ${parts.join(', ')} e ${last}?`;
}

function countOf(count: number, one: string, many: string): string | null {
  if (count === 0) return null;
  return `${count} ${count === 1 ? one : many}`;
}

/** The name of each panel tab, said by the rail and as the panel's title. */
export const ROOM_TAB_NAME: Readonly<Record<RoomTab, string>> = {
  combat: 'Combate',
  people: 'Na mesa',
  dice: 'Dados',
  tokens: 'Tokens salvos',
  cycles: 'Ciclos',
};
