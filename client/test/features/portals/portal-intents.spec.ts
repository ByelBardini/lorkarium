import { PLAN_LIMITS, type BoardStateDto, type PlanLimits } from '@lorkarium/contracts';
import { cell } from '@lorkarium/game-core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { boardCommandFailureMessage } from '@/features/board/board-messages';
import { routePortalIntent } from '@/features/portals/portal-intents';
import type { BoardIntent } from '@/renderer/board-renderer';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { VHARN } from '../../support/campaigns-api-fake';
import {
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
  towerStairsContent,
} from '../../support/portal-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { VHARN_GRID, VHARN_SCENE, vharnBoard } from '../../support/table-session-fixtures';

const SPOT: BoardIntent = { kind: 'portalSpotPicked', col: 3, row: 2 };
const NO_PORTALS_ON_FREE =
  'Portais não fazem parte do plano Grátis. O Narrador libera 5 pares por grid.';

describe('routePortalIntent', () => {
  let commands: TableBoardCommandsFake;
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    board = createBoardStore(VHARN.id, () => undefined);
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: boardCommandFailureMessage,
    });
    interaction.getState().allowLayerChoice(true);
    interaction.getState().setTool('portals');
    show({ portals: [towerStairs()] });
  });

  function show(state: Partial<BoardStateDto>): void {
    board.getState().apply({ kind: 'board', state: vharnBoard(state) });
  }

  function route(intent: BoardIntent, limits: PlanLimits | null = PLAN_LIMITS.narrador): boolean {
    return routePortalIntent({ board, interaction, limits }, intent);
  }

  const manyPairs = (count: number) =>
    Array.from({ length: count }, (_, place) =>
      cellarHatch({ id: `c9d0e1f2-a3b4-4c5d-8e6f-7a8b9c0d1e${10 + place}` }),
    );

  it('two clicks on the empty board send one pair with an end on each cell', () => {
    route(SPOT);
    route({ kind: 'portalSpotPicked', col: 8, row: 6 });

    expect(commands.sentAs('createPortal')[0]?.fields).toMatchObject({
      portal: { a: { col: 3, row: 2 }, b: { col: 8, row: 6 } },
    });
  });

  it.each([
    [
      'at 5 of 5 pairs on Narrador',
      5,
      PLAN_LIMITS.narrador,
      'Esta mesa usa o plano Narrador, que permite até 5 pares de portais por grid. A Lenda libera 20.',
    ],
    ['on Grátis with a pair kept', 1, PLAN_LIMITS.free, NO_PORTALS_ON_FREE],
    [
      'at the technical ceiling of the Lenda',
      20,
      PLAN_LIMITS.lenda,
      'O grid já tem portais demais. Apague algum antes.',
    ],
  ])('%s a click puts no A and says why', (_where, count, limits, reason) => {
    show({ portals: manyPairs(count) });

    route(SPOT, limits);

    expect(interaction.getState().portalDraft).toBeNull();
    expect(interaction.getState().notice).toBe(reason);
  });

  it('one pair under the ceiling, a click puts the A', () => {
    show({ portals: manyPairs(4) });

    route(SPOT);

    expect(interaction.getState().portalDraft?.a).toEqual({ col: 3, row: 2 });
  });

  it('on a grid past the plan a click puts no A and says the grid is read only', () => {
    show({ scene: { ...VHARN_SCENE, planLocked: true } });

    route(SPOT);

    expect(interaction.getState().portalDraft).toBeNull();
    expect(interaction.getState().notice).toMatch(/^Este grid passou do limite/);
  });

  it('with the limits of the table not known, a click puts the A', () => {
    route(SPOT, null);

    expect(interaction.getState().portalDraft?.a).toEqual({ col: 3, row: 2 });
  });

  it('a click on an end picks its pair and the line says how to move and delete it', () => {
    route({ kind: 'portalPicked', portalId: TOWER_STAIRS_ID });

    expect(interaction.getState().selectedPortalId).toBe(TOWER_STAIRS_ID);
    expect(interaction.getState().notice).toBe(
      'Arraste um portal para movê-lo; Delete exclui o par.',
    );
  });

  // Regression: the line kept saying how to move a pair already deleted (2026-12-22).
  it('with the picked pair deleted, the line asks for a first portal again', async () => {
    route({ kind: 'portalPicked', portalId: TOWER_STAIRS_ID });

    await interaction.getState().deletePortal(towerStairs());

    expect(interaction.getState().notice).toBe('Clique onde fica o primeiro portal.');
  });

  it('with another pair deleted, the line still says how to move the picked one', async () => {
    route({ kind: 'portalPicked', portalId: TOWER_STAIRS_ID });

    await interaction.getState().deletePortal(cellarHatch());

    expect(interaction.getState().notice).toBe(
      'Arraste um portal para movê-lo; Delete exclui o par.',
    );
  });

  it('an end dropped is one edit of the pair, that end alone on the new cell', () => {
    route({ kind: 'portalDropped', portalId: TOWER_STAIRS_ID, side: 'b', col: 14, row: 3 });

    const { b } = towerStairsContent();
    expect(commands.sentAs('updatePortal').map(({ fields }) => fields)).toMatchObject([
      { portal: towerStairsContent({ b: { ...b, col: 14, row: 3 } }) },
    ]);
  });

  it('an end of a read only pair dropped goes back, sends nothing and says why', () => {
    const dragged = { portalId: TOWER_STAIRS_ID, side: 'b' } as const;
    route({ kind: 'portalMovePreviewed', ...dragged, cell: cell(14, 3) }, PLAN_LIMITS.free);

    route({ kind: 'portalDropped', ...dragged, col: 14, row: 3 }, PLAN_LIMITS.free);

    expect(interaction.getState().portalPreview).toBeNull();
    expect(interaction.getState().notice).toMatch(/^Este portal passou do limite/);
    expect(commands.sent).toEqual([]);
  });

  it('an end dropped after its pair was deleted leaves no shadow behind', () => {
    const dragged = { portalId: TOWER_STAIRS_ID, side: 'b' } as const;
    route({ kind: 'portalMovePreviewed', ...dragged, cell: cell(14, 3) });
    show({ portals: [] });

    route({ kind: 'portalDropped', ...dragged, col: 14, row: 3 });

    expect(interaction.getState().portalPreview).toBeNull();
    expect(commands.sent).toEqual([]);
  });

  it('an end dragged shows where it goes for this viewer only', () => {
    const preview = { portalId: TOWER_STAIRS_ID, side: 'a', cell: cell(6, 5) } as const;

    route({ kind: 'portalMovePreviewed', ...preview });

    expect(interaction.getState().portalPreview).toEqual(preview);
    expect(commands.sent).toEqual([]);
  });

  it('an intent about anything else is not taken', () => {
    expect(route({ kind: 'cameraChanged', zoom: 2 })).toBe(false);
  });
});
