import { cell } from '@lorkarium/game-core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import type { EditEntry } from '@/lib/edit-history';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  towerStairs,
  towerStairsContent,
} from '../support/portal-fixtures';
import { TableBoardCommandsFake } from '../support/table-board-commands-fake';
import { VHARN_GRID } from '../support/table-session-fixtures';

const SCENE = { widthCells: 20, heightCells: 12 };
const NEW_ID = 'd4c5b6a7-e8f9-4a0b-8c1d-2e3f4a5b6c7d';
const OTHER_GRID = { ...VHARN_GRID, sceneId: 'a0b1c2d3-e4f5-4a6b-8c7d-9e0f1a2b3c4d' };
const FIRST_HINT = 'Clique onde fica o primeiro portal.';
const PICKED_HINT = 'Arraste um portal para movê-lo; Delete exclui o par.';
const SECOND_HINT = 'Clique onde fica o portal B; Esc desiste.';
const A = cell(3, 2);
const B = cell(8, 6);

function smallEnd(col: number, row: number) {
  return { col, row, width: 1, height: 1, imageAssetId: null };
}

const NEW_PAIR = { name: null, color: 'violet', a: smallEnd(3, 2), b: smallEnd(8, 6) } as const;

describe('the portals tool', () => {
  let commands: TableBoardCommandsFake;
  let recorded: EditEntry[];
  let scope: typeof VHARN_GRID;
  let interaction: StoreApi<BoardInteractionStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    recorded = [];
    scope = VHARN_GRID;
    interaction = createBoardInteractionStore({
      scopeOf: () => scope,
      commands,
      describeRefusal: (failure) => `recusado: ${String(failure)}`,
      recordEdit: (entry) => recorded.push(entry),
    });
    local().allowLayerChoice(true);
    local().setTool('portals');
  });

  const local = (): BoardInteractionStore => interaction.getState();
  const put = (spot: typeof A): Promise<void> => local().putPortalEnd(spot, SCENE);
  const pick = (portalId: string): void => local().pointer({ kind: 'portalPicked', portalId });
  const hover = (over: typeof A | null): void =>
    local().pointer({ kind: 'pointerHovered', cell: over });
  const confirmNewPair = (): void =>
    commands.answerWith({ ok: true, version: 2, createdIds: [NEW_ID] });

  describe('creating a pair', () => {
    it('the first click keeps the A here, sends nothing and asks for the B', async () => {
      await put(A);

      expect(local().portalDraft).toMatchObject({ color: 'violet', a: A, b: null });
      expect(local().notice).toBe(SECOND_HINT);
      expect(commands.sent).toEqual([]);
    });

    it('the second click sends one createPortal: both ends 1×1, unnamed and shown', async () => {
      await put(A);
      await put(B);

      expect(commands.sent).toEqual([
        { name: 'createPortal', ...VHARN_GRID, fields: { portal: NEW_PAIR, hidden: false } },
      ]);
    });

    it('confirmed, the new pair is picked, the A goes and the creation is on the undo stack', async () => {
      confirmNewPair();
      await put(A);
      await put(B);

      expect(local()).toMatchObject({
        selectedPortalId: NEW_ID,
        portalDraft: null,
        // Regression: the line still asked for a first portal with the new pair picked (2026-12-22).
        notice: PICKED_HINT,
      });
      expect(recorded).toEqual([
        [{ kind: 'portalAdded', id: NEW_ID, portal: NEW_PAIR, hidden: false }],
      ]);
    });

    it('with a pair picked, the first click lets it go and starts another', async () => {
      pick(TOWER_STAIRS_ID);
      await put(A);

      expect(local().selectedPortalId).toBeNull();
      expect(local().portalDraft?.a).toEqual(A);
    });

    it('a color picked with the A put goes on this pair and on the next one', async () => {
      await put(A);
      local().setPortalColor('moss');
      await put(B);

      expect(commands.sentAs('createPortal')[0]?.fields).toMatchObject({
        portal: { color: 'moss' },
      });
      expect(local().portalColor).toBe('moss');
    });

    it('a color picked while the pair is on its way is only for the next one', async () => {
      await put(A);
      commands.hold();
      const sending = put(B);
      local().setPortalColor('moss');

      expect(local().portalDraft?.color).toBe('violet');
      confirmNewPair();
      commands.release();
      await sending;
      expect(local()).toMatchObject({ portalDraft: null, selectedPortalId: NEW_ID });
    });

    it('the next pair takes the last color put on a pair', async () => {
      await local().changePortal(towerStairs(), { color: 'moss' });
      await put(A);
      await put(B);

      expect(commands.sentAs('createPortal')[0]?.fields).toMatchObject({
        portal: { color: 'moss' },
      });
    });

    it('a color the server refused is not the next one', async () => {
      commands.answerWith({ ok: false, failure: 'portal_not_found' });
      await local().changePortal(towerStairs(), { color: 'moss' });
      await put(A);

      expect(local().portalDraft?.color).toBe('violet');
    });

    it('the B follows the pointer, and shows nowhere off the grid or over the A', async () => {
      await put(A);
      hover(B);
      expect(local().portalDraft?.b).toEqual(B);
      hover(cell(3, 2));
      expect(local().portalDraft?.b).toBeNull();
      hover(B);
      hover(null);
      expect(local().portalDraft?.b).toBeNull();
    });

    it('with no A put, the pointer over the board changes nothing', () => {
      const before = local();
      hover(B);

      expect(local()).toBe(before);
    });

    it('the second click over the A warns, sends nothing and still waits for the B', async () => {
      await put(A);
      await put(cell(3, 2));

      expect(local().notice).toBe('recusado: portal_ends_overlap');
      expect(local().portalDraft?.a).toEqual(A);
      expect(commands.sent).toEqual([]);
    });

    it('refused, the status line says why and the A waits for another try', async () => {
      commands.answerWith({ ok: false, failure: 'portal_limit' });
      await put(A);
      await put(B);

      expect(local().notice).toBe('recusado: portal_limit');
      expect(local().selectedPortalId).toBeNull();
      expect(recorded).toEqual([]);

      confirmNewPair();
      await put(B);
      expect(local().selectedPortalId).toBe(NEW_ID);
    });

    it('a third click before the answer sends no second pair, and the B stays where it was clicked', async () => {
      confirmNewPair();
      await put(A);
      commands.hold();
      const sending = put(B);
      hover(cell(1, 1));
      await put(cell(1, 1));

      expect(local().portalDraft?.b).toEqual(B);
      expect(commands.sentAs('createPortal')).toHaveLength(1);
      commands.release();
      await sending;
      expect(local().selectedPortalId).toBe(NEW_ID);
    });

    it('read only, a click puts nothing; with the A put, the B waits for the connection', async () => {
      local().setReadOnly(true);
      await put(A);
      expect(local().portalDraft).toBeNull();

      local().setReadOnly(false);
      await put(A);
      local().setReadOnly(true);
      await put(B);
      expect(local().portalDraft?.a).toEqual(A);
      expect(commands.sent).toEqual([]);
    });
  });

  describe('giving up the A', () => {
    it.each<[string, () => void]>([
      ['Esc', () => local().escape()],
      ['another tool', () => local().setTool('select')],
      ['no longer being the master', () => local().allowLayerChoice(false)],
      ['leaving the grid', () => local().dropPortalDraft()],
      ['a click on a pair', () => pick(CELLAR_HATCH_ID)],
    ])('%s takes the A off, and nothing is sent', async (_name, giveUp) => {
      await put(A);
      expect(local().portalDraft).not.toBeNull();
      giveUp();

      expect(local().portalDraft).toBeNull();
      expect(local().notice).not.toBe(SECOND_HINT);
      expect(commands.sent).toEqual([]);
    });

    it('a click on a pair with the A put picks that pair and asks for a first end again', async () => {
      await put(A);
      pick(CELLAR_HATCH_ID);

      expect(local()).toMatchObject({ selectedPortalId: CELLAR_HATCH_ID, notice: FIRST_HINT });
    });

    it('the group moving to another grid takes the A off; a snapshot of the same grid keeps it', async () => {
      await put(A);
      local().dropPreview();
      expect(local().portalDraft?.a).toEqual(A);

      scope = OTHER_GRID;
      local().dropPreview();
      expect(local().portalDraft).toBeNull();
      expect(local().notice).toBe(FIRST_HINT);
    });

    it('Esc before the answer: the pair is still undoable, but it is not picked', async () => {
      confirmNewPair();
      await put(A);
      commands.hold();
      const sending = put(B);
      local().escape();
      commands.release();
      await sending;

      expect(local().selectedPortalId).toBeNull();
      expect(recorded).toHaveLength(1);
    });

    it('an answer that comes late leaves alone the A put after it', async () => {
      confirmNewPair();
      await put(A);
      commands.hold();
      const sending = put(B);
      local().escape();
      await put(A);
      commands.release();
      await sending;

      expect(local().portalDraft?.a).toEqual(A);
      expect(local().selectedPortalId).toBeNull();
    });
  });

  describe('picking', () => {
    it.each<[string, () => void]>([
      ['Esc', () => local().escape()],
      ['another tool', () => local().setTool('ruler')],
      ['no longer being the master', () => local().allowLayerChoice(false)],
    ])('%s lets the picked pair go', (_name, letGo) => {
      pick(TOWER_STAIRS_ID);
      expect(local().selectedPortalId).toBe(TOWER_STAIRS_ID);
      letGo();

      expect(local().selectedPortalId).toBeNull();
    });
  });

  describe('moving an end', () => {
    const dragTo = (over: typeof A | null): void =>
      local().pointer({
        kind: 'portalMovePreviewed',
        portalId: TOWER_STAIRS_ID,
        side: 'a',
        cell: over,
      });

    it('the dragged end shows under the pointer, and Esc puts it back', () => {
      dragTo(cell(6, 5));
      expect(local().portalPreview).toEqual({
        portalId: TOWER_STAIRS_ID,
        side: 'a',
        cell: cell(6, 5),
      });
      dragTo(null);
      expect(local().portalPreview).toBeNull();
    });

    it('a drop sends the whole pair with the new end, expecting it as it was, and is undoable', async () => {
      const moved = towerStairsContent({
        a: { col: 6, row: 5, width: 2, height: 1, imageAssetId: null },
      });

      await local().movePortalEnd(towerStairs(), 'a', cell(6, 5), SCENE);

      expect(commands.sent).toEqual([
        {
          name: 'updatePortal',
          ...VHARN_GRID,
          fields: { portalId: TOWER_STAIRS_ID, portal: moved, expect: towerStairsContent() },
        },
      ]);
      expect(recorded).toEqual([
        [{ kind: 'portalChanged', id: TOWER_STAIRS_ID, from: towerStairsContent(), to: moved }],
      ]);
      expect(local().portalPreview).toBeNull();
    });

    it('the end stays where it was dropped until the server answers', async () => {
      commands.hold();
      const moving = local().movePortalEnd(towerStairs(), 'b', cell(10, 9), SCENE);

      expect(local().portalPreview).toEqual({
        portalId: TOWER_STAIRS_ID,
        side: 'b',
        cell: cell(10, 9),
      });
      commands.release();
      await moving;
      expect(local().portalPreview).toBeNull();
    });

    it('the answer of one drop leaves alone the next drag', async () => {
      commands.hold();
      const moving = local().movePortalEnd(towerStairs(), 'b', cell(10, 9), SCENE);
      dragTo(cell(1, 1));
      commands.release();
      await moving;

      expect(local().portalPreview?.cell).toEqual(cell(1, 1));
    });

    it('dropped over the other end it goes back with a warning, and nothing is sent', async () => {
      dragTo(cell(11, 8));
      await local().movePortalEnd(towerStairs(), 'a', cell(11, 8), SCENE);

      expect(local().portalPreview).toBeNull();
      expect(local().notice).toBe('recusado: portal_ends_overlap');
      expect(commands.sent).toEqual([]);
    });

    it('dropped where part of it leaves the grid it goes back, saying so', async () => {
      await local().movePortalEnd(towerStairs(), 'a', cell(19, 4), SCENE);

      expect(local().notice).toBe('recusado: out_of_scene');
      expect(commands.sent).toEqual([]);
    });

    it('dropped on its own cell sends nothing', async () => {
      dragTo(cell(5, 4));
      await local().movePortalEnd(towerStairs(), 'a', cell(5, 4), SCENE);

      expect(local().portalPreview).toBeNull();
      expect(commands.sent).toEqual([]);
    });

    it('dropped on its own cell in a grid that shrank under it, it gives no warning', async () => {
      await local().movePortalEnd(towerStairs(), 'a', cell(5, 4), {
        widthCells: 10,
        heightCells: 6,
      });

      expect(local().refusal).toBeNull();
      expect(commands.sent).toEqual([]);
    });

    it('refused, it goes back and the status line says why', async () => {
      commands.answerWith({ ok: false, failure: 'portal_not_found' });
      await local().movePortalEnd(towerStairs(), 'a', cell(6, 5), SCENE);

      expect(local().portalPreview).toBeNull();
      expect(local().notice).toBe('recusado: portal_not_found');
      expect(recorded).toEqual([]);
    });
  });

  describe('editing the pair', () => {
    it('a new name sends the whole pair and answers that it has it', async () => {
      const confirmed = await local().changePortal(towerStairs(), { name: 'Alçapão' });

      const renamed = towerStairsContent({ name: 'Alçapão' });
      expect(confirmed).toBe(true);
      expect(commands.sentAs('updatePortal').map(({ fields }) => fields)).toEqual([
        { portalId: TOWER_STAIRS_ID, portal: renamed, expect: towerStairsContent() },
      ]);
      expect(recorded).toEqual([
        [{ kind: 'portalChanged', id: TOWER_STAIRS_ID, from: towerStairsContent(), to: renamed }],
      ]);
    });

    it('the values it already has send nothing', async () => {
      const { name, color, a } = towerStairsContent();
      const confirmed = await local().changePortal(towerStairs(), { name, color, a });

      expect(confirmed).toBe(true);
      expect(commands.sent).toEqual([]);
    });

    it('refused, it answers no and says why', async () => {
      commands.answerWith({ ok: false, failure: 'stale_undo' });
      const confirmed = await local().changePortal(towerStairs(), { name: 'Alçapão' });

      expect(confirmed).toBe(false);
      expect(local().refusal?.text).toBe('recusado: stale_undo');
      expect(local().notice).toBe('recusado: stale_undo');
      expect(recorded).toEqual([]);
    });

    it('read only, it answers no and sends nothing', async () => {
      local().setReadOnly(true);

      expect(await local().changePortal(towerStairs(), { name: 'Alçapão' })).toBe(false);
      expect(commands.sent).toEqual([]);
    });
  });

  describe('deleting the pair', () => {
    it('sends one deletePortal expecting the pair, lets it go and is undoable, hidden as it was', async () => {
      pick(TOWER_STAIRS_ID);
      await local().deletePortal(towerStairs({ hidden: true }));

      expect(commands.sent).toEqual([
        {
          name: 'deletePortal',
          ...VHARN_GRID,
          fields: { portalId: TOWER_STAIRS_ID, expect: towerStairsContent() },
        },
      ]);
      expect(local().selectedPortalId).toBeNull();
      expect(recorded).toEqual([
        [
          {
            kind: 'portalRemoved',
            id: TOWER_STAIRS_ID,
            portal: towerStairsContent(),
            hidden: true,
          },
        ],
      ]);
    });

    it('from the menu of another pair, the picked one stays picked', async () => {
      pick(CELLAR_HATCH_ID);
      await local().deletePortal(towerStairs());

      expect(local().selectedPortalId).toBe(CELLAR_HATCH_ID);
    });

    it('refused, the pair stays picked and the status line says why', async () => {
      commands.answerWith({ ok: false, failure: 'portal_not_found' });
      pick(TOWER_STAIRS_ID);
      await local().deletePortal(towerStairs());

      expect(local().selectedPortalId).toBe(TOWER_STAIRS_ID);
      expect(local().notice).toBe('recusado: portal_not_found');
      expect(recorded).toEqual([]);
    });

    it('read only, nothing is sent', async () => {
      local().setReadOnly(true);
      await local().deletePortal(towerStairs());

      expect(commands.sent).toEqual([]);
    });
  });

  it('crossing a pair never goes on the undo stack', async () => {
    await local().command((table, at) => table.crossPortal(at, TOWER_STAIRS_ID, [NEW_ID]));

    expect(commands.sentAs('crossPortal')).toHaveLength(1);
    expect(recorded).toEqual([]);
  });
});
