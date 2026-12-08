import type { CombatantDto, CombatDto, TokenDto } from '@lorkarium/contracts';
import { canRunEntry } from './combat-entries';

/** Who looks at the row and whether the table has its players roll their own initiative. */
export type InitiativeRollRights = Readonly<{ isMaster: boolean; playersRoll: boolean }>;

/** Some token of the entry is controlled by a player of the table (`playerIdsOf(members)`); a
 *  token only the master controls, or none, makes an NPC, and so does an entry without token.
 *
 *  Example: `isPlayerEntry(kaelEntry, board.tokens, playerIdsOf(members)) // true` */
export function isPlayerEntry(
  entry: CombatantDto,
  tokens: readonly TokenDto[],
  playerIds: readonly string[],
): boolean {
  const players = new Set(playerIds);
  return entry.tokenIds.some((id) =>
    tokens.find((token) => token.id === id)?.controllerIds.some((user) => players.has(user)),
  );
}

/** What "Rolar NPCs" rolls: the blank entries no player controls, in the order of the combat (a
 *  group rolled together is one entry, so it rolls once).
 *
 *  Example: `blankNpcEntriesOf(combat, board.tokens, playerIds).map(({ id }) => id)` */
export function blankNpcEntriesOf(
  combat: CombatDto,
  tokens: readonly TokenDto[],
  playerIds: readonly string[],
): CombatantDto[] {
  return combat.combatants.filter(
    (entry) => entry.initiative === null && !isPlayerEntry(entry, tokens, playerIds),
  );
}

/** How many entries still have no initiative.
 *
 *  Example: `missingInitiativeCount(combat) // 2` */
export function missingInitiativeCount(combat: CombatDto): number {
  return combat.combatants.filter(({ initiative }) => initiative === null).length;
}

/** The dice on the row: the master rolls any entry at any time (rerolls); a player, only a blank
 *  entry they run, and only while the table has its players roll.
 *
 *  Example: `canRollInitiative(entry, seenTokens, { isMaster: false, playersRoll: true })` */
export function canRollInitiative(
  entry: CombatantDto,
  tokens: readonly TokenDto[],
  rights: InitiativeRollRights,
): boolean {
  if (rights.isMaster) return true;
  if (!rights.playersRoll || entry.initiative !== null) return false;
  return canRunEntry(entry, tokens, false);
}

/** The typed initiative field: the master always; a player on an entry they run, only while the
 *  table does not roll (then the value comes from the roll alone).
 *
 *  Example: `canTypeInitiative(entry, seenTokens, { isMaster: false, playersRoll: false })` */
export function canTypeInitiative(
  entry: CombatantDto,
  tokens: readonly TokenDto[],
  rights: InitiativeRollRights,
): boolean {
  if (rights.isMaster) return true;
  return !rights.playersRoll && canRunEntry(entry, tokens, false);
}
