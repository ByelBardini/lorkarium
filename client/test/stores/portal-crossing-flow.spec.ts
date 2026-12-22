import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cell } from '@lorkarium/game-core';
import { watchPortalCrossing, type PortalQuestion } from '@/stores/portal-crossing-flow';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
} from '../support/portal-fixtures';
import { BRAM_ID, PortalTable, THREE_STEPS, bram } from '../support/portal-table';
import {
  ANA_AT_TABLE,
  BIA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  VHARN_SCENE,
  eventAt,
  kael,
  lyra,
} from '../support/table-session-fixtures';

const SCENE = { widthCells: 20, heightCells: 12 };
const ON_THE_A = { portalId: TOWER_STAIRS_ID, side: 'a' };

let table: PortalTable;
let stop: () => void;

function sitAt(next: PortalTable): void {
  table = next;
  stop = watchPortalCrossing(table.board, table.interaction);
}

function question(): PortalQuestion | null {
  return table.interaction.getState().portalQuestion;
}

beforeEach(() => sitAt(new PortalTable()));
afterEach(() => stop());

describe('the question comes from this viewer’s own move', () => {
  it('a confirmed step onto the A asks about that end and that token', async () => {
    await table.walk(LYRA_ID, 5, 4);

    expect(question()).toMatchObject({ ...ON_THE_A, tokenIds: [LYRA_ID], sending: false });
  });

  it('nothing is asked while the server has not answered', async () => {
    table.commands.hold();
    const sent = table.interaction.getState().moveToken(LYRA_ID, cell(5, 4));
    await Promise.resolve();
    const moves = [{ tokenId: LYRA_ID, col: 5, row: 4 }];
    table.receive({ type: 'tokensMoved', payload: { moves } });
    expect(question()).toBeNull();

    table.commands.release();
    await sent;
    expect(question()).toMatchObject({ tokenIds: [LYRA_ID] });
  });

  it('with an event missing, it is asked before the board shows the move', async () => {
    table.commands.hold();
    const sent = table.interaction.getState().moveToken(LYRA_ID, cell(5, 4));
    await Promise.resolve();
    // Version 6 on a board at 4: the board waits for the snapshot.
    const moves = [{ tokenId: LYRA_ID, col: 5, row: 4 }];
    const event = eventAt(6, { type: 'tokensMoved', payload: { moves } });
    table.board.getState().apply({ kind: 'boardEvent', event });

    table.commands.release();
    await sent;

    expect(table.tokenOf(LYRA_ID)).toMatchObject({ col: 4 });
    expect(question()).toMatchObject({ tokenIds: [LYRA_ID] });
  });

  it('a drag dropped on the portal asks like the arrows do', async () => {
    const group = {
      scene: SCENE,
      members: [{ tokenId: LYRA_ID, col: 4, row: 4, width: 1, height: 1 }],
    };
    table.interaction.getState().dragOver(LYRA_ID, cell(4, 4), cell(5, 4), group);
    await Promise.resolve();

    await table.confirm([{ tokenId: LYRA_ID, col: 5, row: 4 }], () =>
      table.interaction.getState().dropToken(LYRA_ID, cell(5, 4)),
    );

    expect(question()).toMatchObject({ ...ON_THE_A, tokenIds: [LYRA_ID] });
  });

  it('tokens dragged together with a drawing ask too', async () => {
    const tokens = [{ tokenId: LYRA_ID, from: cell(4, 4), to: cell(5, 4) }];

    await table.confirm([{ tokenId: LYRA_ID, col: 5, row: 4 }], () =>
      table.interaction.getState().moveSelection({ drawings: [], tokens }),
    );

    expect(question()).toMatchObject({ ...ON_THE_A, tokenIds: [LYRA_ID] });
  });

  it('passing over the portal and stopping past it asks nothing', async () => {
    await table.walk(LYRA_ID, 8, 4);

    expect(question()).toBeNull();
  });

  it('after "Ficar", a step inside the same portal asks nothing', async () => {
    await table.walk(LYRA_ID, 5, 4);
    table.interaction.getState().stayOnPortal();

    await table.walk(LYRA_ID, 6, 4);

    expect(question()).toBeNull();
  });

  it('a move the server refused asks nothing', async () => {
    table.commands.answerWith({ ok: false, failure: 'forbidden' });

    await table.interaction.getState().moveToken(LYRA_ID, cell(5, 4));

    expect(question()).toBeNull();
  });

  it.each([
    ['someone else’s move, a patrol or an undo', 'tokensMoved'],
    ['the arrival of a crossing', 'tokensTeleported'],
  ] as const)('%s asks nothing', (_what, type) => {
    table.receive({ type, payload: { moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] } });

    expect(table.tokenOf(LYRA_ID)).toMatchObject({ col: 12, row: 8 });
    expect(question()).toBeNull();
  });

  it('the master moving onto a hidden pair is asked: they may cross it', async () => {
    stop();
    const viewer = { userId: ANA_AT_TABLE.userId, role: 'master' as const };
    sitAt(new PortalTable({ viewer, portals: [towerStairs({ hidden: true })] }));

    await table.walk(LYRA_ID, 5, 4);

    expect(question()).toMatchObject(ON_THE_A);
  });

  it('a move onto the B asks about the B', async () => {
    await table.walk(LYRA_ID, 12, 8);

    expect(question()).toMatchObject({ portalId: TOWER_STAIRS_ID, side: 'b' });
  });
});

describe('a group', () => {
  it('three moved and two on the portal: one question with the two', async () => {
    await table.walkTogether(THREE_STEPS);

    expect(question()?.tokenIds.toSorted()).toEqual([LYRA_ID, KAEL_ID].toSorted());
  });

  it('one that was already on the end goes along with the one that entered', async () => {
    await table.walk(LYRA_ID, 5, 4);
    table.interaction.getState().stayOnPortal();

    await table.walkTogether([
      { tokenId: LYRA_ID, col: 6, row: 4 },
      { tokenId: BRAM_ID, col: 5, row: 4 },
    ]);

    expect(question()?.tokenIds.toSorted()).toEqual([LYRA_ID, BRAM_ID].toSorted());
  });

  // Lyra goes to the stairs and Kael to the hatch at (1, 1).
  const APART = [
    { tokenId: LYRA_ID, col: 5, row: 4 },
    { tokenId: KAEL_ID, col: 1, row: 1 },
  ];

  it('on different portals, the dragged token’s portal is asked about', async () => {
    table.show({
      portals: [towerStairs(), cellarHatch()],
      tokens: [lyra({ col: 4, row: 4 }), kael({ col: 0, row: 1 })],
    });
    const members = [
      { tokenId: LYRA_ID, col: 4, row: 4, width: 1, height: 1 },
      { tokenId: KAEL_ID, col: 0, row: 1, width: 1, height: 1 },
    ];
    const drag = { scene: SCENE, members };
    table.interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
    table.interaction.getState().dragOver(KAEL_ID, cell(0, 1), cell(1, 1), drag);
    await Promise.resolve();

    await table.confirm(APART, () => table.interaction.getState().dropToken(KAEL_ID, cell(1, 1)));

    expect(question()).toMatchObject({ portalId: CELLAR_HATCH_ID, tokenIds: [KAEL_ID] });
  });

  it('on different portals with no token dragged, the first selected decides', async () => {
    table.show({ portals: [towerStairs(), cellarHatch()] });
    table.interaction.getState().selectMany([KAEL_ID, LYRA_ID], { additive: false });

    await table.walkTogether(APART);

    expect(question()).toMatchObject({ portalId: CELLAR_HATCH_ID, tokenIds: [KAEL_ID] });
  });
});

describe('the life of the question', () => {
  beforeEach(() => table.walk(LYRA_ID, 5, 4));

  it.each([
    [
      'the token leaves',
      () =>
        table.receive({
          type: 'tokensMoved',
          payload: { moves: [{ tokenId: LYRA_ID, col: 5, row: 6 }] },
        }),
    ],
    [
      'the pair is deleted (or hidden from this player)',
      () => table.receive({ type: 'portalDeleted', payload: { portalId: TOWER_STAIRS_ID } }),
    ],
    [
      'the end is moved away',
      () => {
        const portal = towerStairs({ a: { ...towerStairs().a, col: 9 } });
        table.receive({ type: 'portalUpdated', payload: { portal } });
      },
    ],
    [
      'the group is taken to another grid',
      () => table.show({ scene: { ...VHARN_SCENE, id: CELLAR_HATCH_ID }, portals: [], tokens: [] }),
    ],
    [
      'Bia stops controlling the token',
      () => table.show({ tokens: [lyra({ col: 5, row: 4, canControl: false })] }),
    ],
    [
      'Bia becomes a spectator',
      () =>
        table.show({
          viewer: { userId: BIA_AT_TABLE.userId, role: 'spectator' },
          tokens: [lyra({ col: 5, row: 4 })],
        }),
    ],
    ['the room stops showing this grid', () => stop()],
  ])('goes when %s', (_when, happen) => {
    expect(question()).not.toBeNull();

    happen();

    expect(question()).toBeNull();
  });

  it('stays, the very same, through a change of something else', () => {
    const asked = question();

    table.receive({
      type: 'tokensMoved',
      payload: { moves: [{ tokenId: BRAM_ID, col: 9, row: 9 }] },
    });

    expect(asked).not.toBeNull();
    expect(question()).toBe(asked);
  });

  it('goes on with who stayed when one of the group leaves', async () => {
    await table.walkTogether([
      { tokenId: LYRA_ID, col: 6, row: 4 },
      { tokenId: BRAM_ID, col: 5, row: 4 },
    ]);

    table.receive({
      type: 'tokensMoved',
      payload: { moves: [{ tokenId: LYRA_ID, col: 9, row: 9 }] },
    });

    expect(question()?.tokenIds).toEqual([BRAM_ID]);
  });

  it('entering another portal replaces it', async () => {
    table.show({
      portals: [towerStairs(), cellarHatch()],
      tokens: [lyra({ col: 5, row: 4 }), bram({ col: 0, row: 1 })],
    });

    await table.walk(BRAM_ID, 1, 1);

    expect(question()).toMatchObject({ portalId: CELLAR_HATCH_ID, tokenIds: [BRAM_ID] });
  });

  it('left and entered again, it is asked again', async () => {
    table.interaction.getState().stayOnPortal();
    await table.walk(LYRA_ID, 5, 6);

    await table.walk(LYRA_ID, 5, 4);

    expect(question()).toMatchObject(ON_THE_A);
  });
});

describe('answering', () => {
  beforeEach(async () => {
    await table.walk(LYRA_ID, 5, 4);
    expect(question()).not.toBeNull();
  });

  it('"Ficar" sends nothing and the question goes', () => {
    table.interaction.getState().stayOnPortal();

    expect(question()).toBeNull();
    expect(table.crossings()).toEqual([]);
  });

  it('Esc on the board is "Ficar"', () => {
    table.interaction.getState().escape();

    expect(question()).toBeNull();
    expect(table.crossings()).toEqual([]);
  });

  it('"Atravessar" twice in a row sends one command, and the ok takes the question away', async () => {
    table.commands.hold();
    const first = table.interaction.getState().crossPortal();
    const second = table.interaction.getState().crossPortal();
    expect(question()).toMatchObject({ sending: true });

    table.commands.release();
    await Promise.all([first, second]);

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
    expect(question()).toBeNull();
  });

  it('with the command on its way, "Ficar" and Esc wait for the answer', async () => {
    table.commands.hold();
    const sent = table.interaction.getState().crossPortal();

    table.interaction.getState().stayOnPortal();
    table.interaction.getState().escape();

    expect(question()).toMatchObject({ sending: true });
    table.commands.release();
    await sent;
  });

  it('refused, it stays with the reason and another try sends a new command', async () => {
    table.commands.answerWith({ ok: false, failure: 'no_free_cells' });
    await table.interaction.getState().crossPortal();
    expect(question()).toMatchObject({ sending: false, failure: 'no_free_cells' });

    table.commands.answerWith({ ok: true, version: 9 });
    await table.interaction.getState().crossPortal();

    expect(table.crossings()).toHaveLength(2);
    expect(question()).toBeNull();
  });

  it('the refusal of an earlier question does not touch the one that replaced it', async () => {
    table.show({
      portals: [towerStairs(), cellarHatch()],
      tokens: [lyra({ col: 5, row: 4 }), bram({ col: 0, row: 1 })],
    });
    table.commands.answerWith({ ok: false, failure: 'no_free_cells' });
    table.commands.hold();
    const sent = table.interaction.getState().crossPortal();

    table.interaction
      .getState()
      .askToCross({ portalId: CELLAR_HATCH_ID, side: 'a', tokenIds: [BRAM_ID] });

    table.commands.release();
    await sent;

    expect(question()).toMatchObject({ portalId: CELLAR_HATCH_ID, failure: null });
  });

  it('disconnected, neither answer works; reconnected, the same question does', async () => {
    table.interaction.getState().setReadOnly(true);
    await table.interaction.getState().crossPortal();
    table.interaction.getState().stayOnPortal();
    expect(table.crossings()).toEqual([]);
    expect(question()).toMatchObject(ON_THE_A);

    table.interaction.getState().setReadOnly(false);
    await table.interaction.getState().crossPortal();

    expect(table.crossings()).toHaveLength(1);
  });

  it('reconnecting drops the reason of the try the connection lost', async () => {
    table.commands.answerWith({ ok: false, failure: 'offline' });
    await table.interaction.getState().crossPortal();
    expect(question()).toMatchObject({ failure: 'offline' });

    table.interaction.getState().setReadOnly(true);
    table.interaction.getState().setReadOnly(false);

    expect(question()).toMatchObject({ failure: null });
  });

  it('a group given by the token menu crosses with no question before', async () => {
    table.interaction.getState().stayOnPortal();

    await table.interaction
      .getState()
      .crossPortal({ portalId: TOWER_STAIRS_ID, side: 'a', tokenIds: [LYRA_ID] });

    expect(table.crossings()).toEqual([{ portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] }]);
    expect(question()).toBeNull();
  });
});
