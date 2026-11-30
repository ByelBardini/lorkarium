import { z } from 'zod';
import { sessionLeaveAckDto } from '../sessions/session.dto';
import { boardCommandShape } from './board-event.dto';
import { SCENE_CELLS_MAX } from './scene.dto';

/** Subcells per cell side: must match `EXPLORED_SUBDIVISION` of the game-core (contracts depends
 *  only on zod, so the number is written again here). */
const EXPLORED_SUBDIVISION = 4;
export const EXPLORED_SUBCELLS_MAX = SCENE_CELLS_MAX * EXPLORED_SUBDIVISION;
export const EXPLORED_RUNS_MAX = 20_000;

const subcellIndexDto = z
  .number()
  .int()
  .min(0)
  .max(EXPLORED_SUBCELLS_MAX - 1);

/** One horizontal run of explored subcells: `[row, start, length]`, in 1/4 of a cell.
 *
 *  Example: `exploredRunDto.parse([0, 0, 4]) // the first cell of the first row` */
export const exploredRunDto = z.tuple([
  subcellIndexDto,
  subcellIndexDto,
  z.number().int().min(1).max(EXPLORED_SUBCELLS_MAX),
]);
export type ExploredRunDto = z.infer<typeof exploredRunDto>;

/** What one player of the grid has seen so far, inside the snapshot.
 *
 *  Example: `exploredOfUserDto.parse({ userId, runs: [[0, 0, 4]] })` */
export const exploredOfUserDto = z.strictObject({
  userId: z.uuid(),
  runs: z.array(exploredRunDto),
});
export type ExploredOfUserDto = z.infer<typeof exploredOfUserDto>;

/** `fog:explore`: the runs the player's tokens see now and the server does not have yet. Who
 *  explores comes from the connection, never from here (§7.3).
 *
 *  Example: `exploreCommandDto.parse({ actionId, campaignId, sceneId, runs: [[0, 0, 4]] })` */
export const exploreCommandDto = z.strictObject({
  ...boardCommandShape,
  runs: z.array(exploredRunDto).min(1).max(EXPLORED_RUNS_MAX),
});
export type ExploreCommandDto = z.infer<typeof exploreCommandDto>;

/** `fog:resetExplored`, by the master: `userId` names the player whose memory goes back to black,
 *  `null` erases everyone's.
 *
 *  Example: `resetExploredCommandDto.parse({ actionId, campaignId, sceneId, userId: null })` */
export const resetExploredCommandDto = z.strictObject({
  ...boardCommandShape,
  userId: z.uuid().nullable(),
});
export type ResetExploredCommandDto = z.infer<typeof resetExploredCommandDto>;

/** Answer to both commands: a bare `ok` (union and reset are idempotent, so no version) or the
 *  API error. */
export const exploreAckDto = sessionLeaveAckDto;
export type ExploreAckDto = z.infer<typeof exploreAckDto>;
export const resetExploredAckDto = sessionLeaveAckDto;
export type ResetExploredAckDto = z.infer<typeof resetExploredAckDto>;

/** `fog:explored`: to the grid's room, the runs one player just added. No `version`, like
 *  `board:pinged`: applying it twice changes nothing.
 *
 *  Example: `fogExploredEventDto.safeParse(payload).success` */
export const fogExploredEventDto = z.strictObject({
  campaignId: z.uuid(),
  sceneId: z.uuid(),
  userId: z.uuid(),
  runs: z.array(exploredRunDto).min(1).max(EXPLORED_RUNS_MAX),
});
export type FogExploredEventDto = z.infer<typeof fogExploredEventDto>;

/** `fog:explorationReset`: the master erased the memory of one player (`userId`) or of all
 *  (`null`) on this grid.
 *
 *  Example: `fogExplorationResetEventDto.parse({ campaignId, sceneId, userId: null })` */
export const fogExplorationResetEventDto = z.strictObject({
  campaignId: z.uuid(),
  sceneId: z.uuid(),
  userId: z.uuid().nullable(),
});
export type FogExplorationResetEventDto = z.infer<typeof fogExplorationResetEventDto>;

type ExplorationAck<Answer> = (answer: Answer) => void;

export type ExplorationClientEvents = {
  'fog:explore': (command: ExploreCommandDto, ack: ExplorationAck<ExploreAckDto>) => void;
  'fog:resetExplored': (
    command: ResetExploredCommandDto,
    ack: ExplorationAck<ResetExploredAckDto>,
  ) => void;
};

export type ExplorationServerEvents = {
  'fog:explored': (event: FogExploredEventDto) => void;
  'fog:explorationReset': (event: FogExplorationResetEventDto) => void;
};
