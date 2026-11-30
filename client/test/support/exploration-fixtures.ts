import type {
  ExploredOfUserDto,
  ExploredRunDto,
  FogExploredEventDto,
  FogExplorationResetEventDto,
} from '@lorkarium/contracts';
import { BIA_AT_TABLE, CAIO_AT_TABLE, VHARN_GRID } from './table-session-fixtures';

export const BIA_ID = BIA_AT_TABLE.userId;
export const CAIO_ID = CAIO_AT_TABLE.userId;

/** The first cell of the first row of the grid, in subcells. */
export const FIRST_CELL: readonly ExploredRunDto[] = [[0, 0, 4]];

/** What one player saw, as the snapshot brings it.
 *
 *  Example: `exploredOf(BIA_ID, [[0, 0, 4]])` */
export function exploredOf(
  userId: string,
  runs: readonly ExploredRunDto[] = FIRST_CELL,
): ExploredOfUserDto {
  return { userId, runs: [...runs] };
}

/** `fog:explored` of VHARN's group grid: the runs Bia just added.
 *
 *  Example: `fogExplored([[1, 0, 4]], { userId: CAIO_ID })` */
export function fogExplored(
  runs: readonly ExploredRunDto[] = FIRST_CELL,
  overrides: Partial<FogExploredEventDto> = {},
): FogExploredEventDto {
  return { ...VHARN_GRID, userId: BIA_ID, runs: [...runs], ...overrides };
}

/** `fog:explorationReset` of VHARN's group grid: one player's memory, or everyone's (`null`).
 *
 *  Example: `fogExplorationReset(null)` */
export function fogExplorationReset(
  userId: string | null,
  overrides: Partial<FogExplorationResetEventDto> = {},
): FogExplorationResetEventDto {
  return { ...VHARN_GRID, userId, ...overrides };
}
