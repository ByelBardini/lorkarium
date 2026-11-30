export type ExplorationErrorCode = 'EXPLORATION_OFF' | 'PLAYER_NOT_FOUND';

/** Every refusal of the explored memory of its own; the gateway turns `code` into the ack error. */
export class ExplorationError extends Error {
  constructor(
    readonly code: ExplorationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ExplorationError';
  }
}

/** The grid keeps no memory: its vision is off or the master turned "remember" off. */
export class ExplorationOffError extends ExplorationError {
  constructor(
    readonly sceneId: string,
    readonly visionMode: string,
    readonly rememberExplored: boolean,
  ) {
    super(
      'EXPLORATION_OFF',
      `grid ${sceneId} keeps no explored memory (vision ${visionMode}, remember ${String(rememberExplored)}); expected the vision dark or daylight with remember on`,
    );
  }
}

/** The master named, to erase, someone who is not a player of the table. */
export class PlayerNotFoundError extends ExplorationError {
  constructor(
    readonly campaignId: string,
    readonly userId: string,
  ) {
    super(
      'PLAYER_NOT_FOUND',
      `user ${userId} is not a player of campaign ${campaignId}; expected the id of a player of the table or null for everyone`,
    );
  }
}
