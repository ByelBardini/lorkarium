import type { BoardStateDto, TokenDto, VeiledLightDto } from '@lorkarium/contracts';
import { cell, exploredMapOf, mapWithRuns } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { levelOf } from '@/lib/board-sight';
import { startRoute } from '@/lib/token-route';
import {
  shownExploredNowOf,
  sightNowOf,
  type SightInteraction,
} from '@/features/board/use-board-sight';
import { NO_SIGHT_OUTLINES } from '@/lib/sight-geometry';
import type { PatrolClock, PatrolPoses } from '@/lib/patrol-poses';
import { playerIdsOf } from '@/lib/table-role';
import type { TokenDrag } from '@/stores/board-interaction-store';
import { createTablePresenceStore } from '@/stores/table-presence-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { northWall } from '../../support/wall-fixtures';
import { veiledTorch } from '../../support/light-fixtures';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  CAIO_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  VHARN_SCENE,
  duda,
  kael,
  lyra,
  vharnBoard,
  vharnState,
} from '../../support/table-session-fixtures';

// Lyra (Bia's) at (3, 4) has no darkvision and a lit torch of 3 + 3 cells; the ogre at (11, 4) is
// hidden from her confirmed cell and seen with Lyra at (9, 4).
const OGRE_ID = 'aa11bb22-cc33-4d44-8e55-ff6677889900';
const LYRA = lyra({
  sight: null,
  light: { bright: 3, dim: 3, color: null, angle: 360 },
  lightLit: true,
});
const OGRE: TokenDto = kael({
  canControl: false,
  controllerIds: [],
  id: OGRE_ID,
  name: 'Ogro',
  col: 11,
  row: 4,
  side: 'enemy',
});
const BOARD: BoardStateDto = vharnBoard({
  viewer: { userId: BIA_AT_TABLE.userId, role: 'player' },
  scene: { ...VHARN_SCENE, vision: 'dark' },
  tokens: [LYRA, OGRE],
});
// Bia is a player: the table's players matter only to a spectator.
const NO_PLAYERS: readonly string[] = [];
const IDLE: SightInteraction = {
  sightPreview: false,
  selectedTokenIds: [],
  drag: null,
  preview: [],
  facingPreview: {},
};

function lyraDraggedTo(col: number, bendAt?: number): TokenDrag {
  const route = startRoute(cell(3, 4), 0);
  return {
    members: [{ tokenId: LYRA_ID, col: 3, row: 4, width: 1, height: 1 }],
    scene: { widthCells: VHARN_SCENE.widthCells, heightCells: VHARN_SCENE.heightCells },
    anchorId: LYRA_ID,
    route: bendAt === undefined ? route : { ...route, bends: [cell(bendAt, 4)] },
    landing: [{ tokenId: LYRA_ID, col, row: 4 }],
  };
}

describe('sightNowOf', () => {
  it('the light of a hidden wolf over the ogre lets Bia see him: veiled lights are part of the filter', () => {
    const before = sightNowOf({ board: BOARD, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const veiledLights = [veiledTorch({ x: 11.5, y: 4.5, bright: 2, dim: 0 })];
    const lit = sightNowOf(
      { board: { ...BOARD, veiledLights }, dragged: {} },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(before, OGRE_ID)).toBe('hidden');
    expect(levelOf(lit, OGRE_ID)).toBe('seen');
  });

  it('with the master dragging Lyra to (9, 4), Bia sees the ogre', () => {
    const sight = sightNowOf(
      { board: BOARD, dragged: { [LYRA_ID]: { col: 9, row: 4 } } },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });

  it('with Bia dragging Lyra to (9, 4), she sees the ogre before dropping', () => {
    const sight = sightNowOf(
      { board: BOARD, dragged: {} },
      { ...IDLE, drag: lyraDraggedTo(9) },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });

  it('with Lyra dropped at (9, 4) and the server yet to answer, the ogre stays seen', () => {
    const preview = [{ tokenId: LYRA_ID, col: 9, row: 4 }];
    const sight = sightNowOf(
      { board: BOARD, dragged: {} },
      { ...IDLE, preview },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });

  it('the same board, preview and shown cells give back the very same sight', () => {
    const table = { board: BOARD, dragged: { [LYRA_ID]: { col: 9, row: 4 } } };
    const first = sightNowOf(table, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);

    expect(
      sightNowOf(
        { ...table, dragged: { ...table.dragged } },
        { ...IDLE },
        NO_PLAYERS,
        NO_SIGHT_OUTLINES,
      ),
    ).toBe(first);
  });

  it('a drag whose route only bends, landing on the same cell, gives back the very same sight', () => {
    const table = { board: BOARD, dragged: {} };
    const straight = sightNowOf(
      table,
      { ...IDLE, drag: lyraDraggedTo(9) },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(
      sightNowOf(table, { ...IDLE, drag: lyraDraggedTo(9, 6) }, NO_PLAYERS, NO_SIGHT_OUTLINES),
    ).toBe(straight);
  });

  it('a new cell in other people’s drags gives a new sight', () => {
    const at = (col: number) =>
      sightNowOf(
        { board: BOARD, dragged: { [LYRA_ID]: { col, row: 4 } } },
        IDLE,
        NO_PLAYERS,
        NO_SIGHT_OUTLINES,
      );
    const nine = at(9);

    expect(at(8)).not.toBe(nine);
  });

  it('without a board nothing is hidden', () => {
    const sight = sightNowOf({ board: null, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);

    expect(sight.active).toBe(false);
    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });
});

describe('sightNowOf while Lyra turns', () => {
  const table = { board: BOARD, dragged: {} };

  it('another facing preview gives a new sight', () => {
    const still = sightNowOf(table, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const turning = sightNowOf(
      table,
      { ...IDLE, facingPreview: { [LYRA_ID]: 180 } },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(turning).not.toBe(still);
  });

  it('the same facing preview gives back the very same sight', () => {
    const first = sightNowOf(
      table,
      { ...IDLE, facingPreview: { [LYRA_ID]: 180 } },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );
    const again = sightNowOf(
      table,
      { ...IDLE, facingPreview: { [LYRA_ID]: 180 } },
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(again).toBe(first);
  });
});

describe('sightNowOf works the filter out again only when what it reads changes', () => {
  // A goblin at (6, 4) that is nobody's eye and carries no light; the ogre stays at (11, 4).
  const GOBLIN_ID = 'bb22cc33-dd44-4e55-8f66-0011223344aa';
  const GOBLIN: TokenDto = { ...OGRE, id: GOBLIN_ID, name: 'Goblin', col: 6, row: 4 };
  const WALLED = { ...BOARD, tokens: [LYRA, OGRE, GOBLIN], walls: [northWall()] };

  it('a new drawing (a new board, the same tokens, walls and lights) gives back the very same sight', () => {
    const before = sightNowOf({ board: WALLED, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const drawn = { ...WALLED, version: WALLED.version + 1, drawings: [] };

    expect(sightNowOf({ board: drawn, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES)).toBe(
      before,
    );
  });

  it('a token moved gives a new sight', () => {
    const before = sightNowOf({ board: WALLED, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const tokens = [LYRA, { ...OGRE, col: 4 }, GOBLIN];

    expect(
      sightNowOf(
        { board: { ...WALLED, tokens }, dragged: {} },
        IDLE,
        NO_PLAYERS,
        NO_SIGHT_OUTLINES,
      ),
    ).not.toBe(before);
  });

  it('a door opening (new walls) gives a new sight', () => {
    const before = sightNowOf({ board: WALLED, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const walls = [northWall({ kind: 'grate' })];

    expect(
      sightNowOf({ board: { ...WALLED, walls }, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES),
    ).not.toBe(before);
  });

  it('someone dragging the goblin into the dark changes only its level', () => {
    const before = sightNowOf({ board: WALLED, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const after = sightNowOf(
      { board: WALLED, dragged: { [GOBLIN_ID]: { col: 15, row: 4 } } },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(before, GOBLIN_ID)).toBe('seen');
    expect(levelOf(after, GOBLIN_ID)).toBe('hidden');
    expect(levelOf(after, OGRE_ID)).toBe(levelOf(before, OGRE_ID));
    expect(after.eyes).toBe(before.eyes);
  });

  it('someone dragging the goblin to a cell where it stays seen gives back the very same sight', () => {
    const before = sightNowOf({ board: WALLED, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    const after = sightNowOf(
      { board: WALLED, dragged: { [GOBLIN_ID]: { col: 5, row: 4 } } },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(after, GOBLIN_ID)).toBe('seen');
    expect(after).toBe(before);
  });

  it('two grids asked in turn (the group and the tab shown) each keep their own sight', () => {
    const otherScene = { ...VHARN_SCENE, id: 'cc33dd44-ee55-4f66-8a77-112233445566' };
    const other = { ...WALLED, scene: { ...otherScene, vision: 'dark' as const } };
    const group = sightNowOf({ board: BOARD, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);
    sightNowOf({ board: other, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);

    expect(sightNowOf({ board: BOARD, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES)).toBe(
      group,
    );
  });
});

describe('sightNowOf for a spectator keys the players by their ids', () => {
  // Duda watches through Bia's Lyra and Caio's Kael, at (3, 4) and (5, 4).
  const DUDA_BOARD: BoardStateDto = vharnBoard({
    viewer: { userId: duda().userId, role: 'spectator' },
    scene: { ...VHARN_SCENE, vision: 'dark' },
    tokens: [
      lyra({ canControl: false }),
      kael({ canControl: false, controllerIds: [CAIO_AT_TABLE.userId] }),
      OGRE,
    ],
  });
  const PLAYERS = [BIA_AT_TABLE.userId, CAIO_AT_TABLE.userId];
  const table = { board: DUDA_BOARD, dragged: {} };

  it('the same players in a new array give back the very same sight', () => {
    const first = sightNowOf(table, IDLE, PLAYERS, NO_SIGHT_OUTLINES);

    expect(sightNowOf(table, IDLE, [...PLAYERS].reverse(), NO_SIGHT_OUTLINES)).toBe(first);
  });

  it('a player demoted (Caio out of the players) gives a new sight without his Kael as an eye', () => {
    const both = sightNowOf(table, IDLE, PLAYERS, NO_SIGHT_OUTLINES);
    const onlyBia = sightNowOf(table, IDLE, [BIA_AT_TABLE.userId], NO_SIGHT_OUTLINES);

    expect(onlyBia).not.toBe(both);
    expect(both.eyeTokenIds).toEqual([LYRA_ID, KAEL_ID]);
    expect(onlyBia.eyeTokenIds).toEqual([LYRA_ID]);
  });

  it('Bia going away (a new roster, the same players) does not work the filter out again', () => {
    const presence = createTablePresenceStore(VHARN.id);
    const members = [ANA_AT_TABLE, { ...BIA_AT_TABLE, online: true }, CAIO_AT_TABLE, duda()];
    presence.getState().apply({ kind: 'state', state: vharnState({ members }) });
    const before = sightNowOf(
      table,
      IDLE,
      playerIdsOf(presence.getState().members),
      NO_SIGHT_OUTLINES,
    );
    const roster = presence.getState().members;
    presence.getState().apply({
      kind: 'memberActivity',
      event: {
        campaignId: VHARN.id,
        version: 2,
        userId: BIA_AT_TABLE.userId,
        awaySince: '2026-10-15T12:05:00.000Z',
        at: '2026-10-15T12:05:00.000Z',
      },
    });

    expect(presence.getState().members).not.toBe(roster);
    expect(
      sightNowOf(table, IDLE, playerIdsOf(presence.getState().members), NO_SIGHT_OUTLINES),
    ).toBe(before);
  });

  it('for Bia, a player, other players never work the filter out again', () => {
    const bia = { board: BOARD, dragged: {} };
    const first = sightNowOf(bia, IDLE, PLAYERS, NO_SIGHT_OUTLINES);

    expect(sightNowOf(bia, IDLE, [BIA_AT_TABLE.userId], NO_SIGHT_OUTLINES)).toBe(first);
  });
});

describe('sightNowOf with patrols', () => {
  const lyraAt9 = new Map([[LYRA_ID, { col: 9, row: 4, facing: 0, glideMs: 1000 }]]);

  // The clock mirrors the board's own veiled lights when none walks, as the store keeps it.
  function patrolAt(
    poses: PatrolPoses,
    veiledLights: VeiledLightDto[] = BOARD.veiledLights,
  ): PatrolClock {
    return { poses, veiledLights, nextChangeInMs: 500 };
  }

  it('with Lyra patrolling past (9, 4), Bia sees the ogre from where Lyra walks', () => {
    const sight = sightNowOf(
      { board: BOARD, dragged: {}, patrol: patrolAt(lyraAt9) },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });

  it('the veiled torch of a hidden patrol lights the ogre from where its walk is now', () => {
    const walked = [veiledTorch({ x: 11.5, y: 4.5, bright: 2, dim: 0 })];
    const veiledLights = [veiledTorch({ x: 0.5, y: 0.5, bright: 2, dim: 0 })];
    const sight = sightNowOf(
      { board: { ...BOARD, veiledLights }, dragged: {}, patrol: patrolAt(new Map(), walked) },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(levelOf(sight, OGRE_ID)).toBe('seen');
  });

  it('a patrol step of a token that is nobody’s eye nor light keeps the eyes’ sight (only its level)', () => {
    const ogreStep = (col: number) =>
      new Map([[OGRE_ID, { col, row: 4, facing: 0, glideMs: 1000 }]]);
    const first = sightNowOf(
      { board: BOARD, dragged: {}, patrol: patrolAt(ogreStep(12)) },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    const next = sightNowOf(
      { board: BOARD, dragged: {}, patrol: patrolAt(ogreStep(13)) },
      IDLE,
      NO_PLAYERS,
      NO_SIGHT_OUTLINES,
    );

    expect(next.eyes).toBe(first.eyes);
  });
});

describe('shownExploredNowOf', () => {
  const BIA_SAW = mapWithRuns(exploredMapOf(VHARN_SCENE.widthCells, VHARN_SCENE.heightCells), [
    [0, 0, 4],
  ]);
  const EXPLORED = new Map([[BIA_AT_TABLE.userId, BIA_SAW]]);

  it("Bia's board shows her memory under the fog", () => {
    const sight = sightNowOf({ board: BOARD, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);

    expect(shownExploredNowOf({ board: BOARD, explored: EXPLORED }, sight)).toBe(BIA_SAW);
  });

  it('before the first snapshot there is nothing to show', () => {
    const sight = sightNowOf({ board: null, dragged: {} }, IDLE, NO_PLAYERS, NO_SIGHT_OUTLINES);

    expect(shownExploredNowOf({ board: null, explored: EXPLORED }, sight)).toBeNull();
  });
});
