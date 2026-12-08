import type { CombatantDto, CombatDto, TokenDto } from '@lorkarium/contracts';
import { canRollInitiative, type InitiativeRollRights } from './initiative-rolls';

/** The entries this player is asked to roll: blank ones they run, while the table has its
 *  players roll, in the order of the combat. The master is never asked (he rolls from the
 *  tracker); an entry added mid-round asks too, out of the rolling phase.
 *
 *  Example: `pendingInitiativeOf(combat, board.tokens, { isMaster: false, playersRoll: true })` */
export function pendingInitiativeOf(
  combat: CombatDto | null,
  tokens: readonly TokenDto[],
  rights: InitiativeRollRights,
): CombatantDto[] {
  if (!combat || rights.isMaster) return [];
  return combat.combatants.filter((entry) => canRollInitiative(entry, tokens, rights));
}

/** The rows of the prompt: the blank entries, plus the ones rolled from it (their total shows
 *  until nothing is left to roll), in the order of the combat.
 *
 *  Example: `promptEntriesOf(combat, pending, rolledIds).map(({ id }) => id)` */
export function promptEntriesOf(
  combat: CombatDto | null,
  pending: readonly CombatantDto[],
  rolledIds: readonly string[],
): CombatantDto[] {
  if (!combat) return [];
  const shown = new Set([...pending.map(({ id }) => id), ...rolledIds]);
  return combat.combatants.filter(({ id }) => shown.has(id));
}

/** Whether the prompt shows: some blank entry the player did not set aside with "Rolar depois".
 *
 *  Example: `isInitiativePromptShown(pending, laterIds) // false right after "Rolar depois"` */
export function isInitiativePromptShown(
  pending: readonly CombatantDto[],
  laterIds: readonly string[],
): boolean {
  return pending.some(({ id }) => !laterIds.includes(id));
}
