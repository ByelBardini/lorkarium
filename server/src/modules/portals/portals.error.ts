import type { PortalSide, SceneSize, TokenBox } from '@lorkarium/game-core';

export type PortalErrorCode =
  'PORTAL_NOT_FOUND' | 'PORTAL_LIMIT' | 'OUT_OF_SCENE' | 'PORTAL_ENDS_OVERLAP' | 'NOT_ON_PORTAL';

/** Every portal refusal of its own; the gateway turns `code` into the ack error. */
export class PortalError extends Error {
  constructor(
    readonly code: PortalErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PortalError';
  }
}

// Also for a pair of another grid or table: telling them apart leaks which ids exist (§2.6).
export class PortalNotFoundError extends PortalError {
  constructor(
    readonly campaignId: string,
    readonly portalId: string,
  ) {
    super('PORTAL_NOT_FOUND', `campaign ${campaignId} has no portal ${portalId} in that scene`);
  }
}

export class PortalLimitError extends PortalError {
  constructor(
    readonly total: number,
    readonly limit: number,
  ) {
    super('PORTAL_LIMIT', `the scene would have ${total} portal pairs; expected at most ${limit}`);
  }
}

// Same code as the token's, the wall's and the light's: the client tells the master the same thing.
export class PortalOutOfSceneError extends PortalError {
  constructor(
    readonly end: TokenBox,
    readonly scene: SceneSize,
  ) {
    super(
      'OUT_OF_SCENE',
      `a portal end ${areaShown(end)} does not fit the ${scene.widthCells}×${scene.heightCells} scene`,
    );
  }
}

export class PortalEndsOverlapError extends PortalError {
  constructor(
    readonly a: TokenBox,
    readonly b: TokenBox,
  ) {
    super(
      'PORTAL_ENDS_OVERLAP',
      `the ends ${areaShown(a)} and ${areaShown(b)} share cells; expected two ends apart`,
    );
  }
}

/** A crossing with a token off the pair, or on the other end than the rest of the group. */
export class NotOnPortalError extends PortalError {
  constructor(
    readonly portalId: string,
    readonly tokenId: string,
    readonly stands: PortalSide | null,
    readonly expected: PortalSide | null,
  ) {
    super(
      'NOT_ON_PORTAL',
      `token ${tokenId} stands on ${sideShown(stands, 'no end')} of portal ${portalId}; expected ${sideShown(expected, 'an end')}, the same for the whole group`,
    );
  }
}

function sideShown(side: PortalSide | null, none: string): string {
  return side ? `end ${side}` : none;
}

/** An end as the messages cite it.
 *
 *  Example: `areaShown({ col: 3, row: 4, width: 2, height: 1 }) // '2×1 at (3, 4)'` */
export function areaShown({ col, row, width, height }: TokenBox): string {
  return `${width}×${height} at (${col}, ${row})`;
}
