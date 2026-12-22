import { describe, expect, it } from 'vitest';
import {
  EMPTY_HISTORY,
  afterUndo,
  inverseOf,
  record,
  remapEntry,
  type EditOp,
} from '@/lib/edit-history';
import { isPortalOp, type PortalOp } from '@/lib/portal-edit-history';
import { TOWER_STAIRS_ID, towerStairsContent } from '../support/portal-fixtures';

const NEW_ID = 'd4c5b6a7-e8f9-4a0b-8c1d-2e3f4a5b6c7d';
const PLACED = { id: TOWER_STAIRS_ID, portal: towerStairsContent(), hidden: true };
const RENAMED = towerStairsContent({ name: 'Alçapão' });
const ADDED: PortalOp = { kind: 'portalAdded', ...PLACED };
const REMOVED: PortalOp = { kind: 'portalRemoved', ...PLACED };
const CHANGED: PortalOp = {
  kind: 'portalChanged',
  id: TOWER_STAIRS_ID,
  from: PLACED.portal,
  to: RENAMED,
};

describe('the undo of a portal pair', () => {
  it('a created pair is undone by deleting it, whole', () => {
    expect(inverseOf([ADDED])).toEqual([REMOVED]);
  });

  it('a deleted pair is undone by creating it again, hidden as it was', () => {
    expect(inverseOf([REMOVED])).toEqual([ADDED]);
  });

  it('an edit is undone by the content the pair had, from the one it got', () => {
    expect(inverseOf([CHANGED])).toEqual([{ ...CHANGED, from: RENAMED, to: PLACED.portal }]);
  });

  it.each([ADDED, REMOVED, CHANGED])('$kind follows the pair to its new id', (op) => {
    expect(remapEntry([op], { [TOWER_STAIRS_ID]: NEW_ID })).toEqual([{ ...op, id: NEW_ID }]);
  });

  it('an op about another pair keeps its id', () => {
    expect(remapEntry([CHANGED], { another: NEW_ID })).toEqual([CHANGED]);
  });

  it('undoing a delete gives the new id to the edits below it and to the redo', () => {
    const history = record(record(EMPTY_HISTORY, [CHANGED]), [REMOVED]);

    expect(afterUndo(history, { [TOWER_STAIRS_ID]: NEW_ID })).toEqual({
      past: [[{ ...CHANGED, id: NEW_ID }]],
      future: [[{ ...REMOVED, id: NEW_ID }]],
    });
  });
});

describe('isPortalOp', () => {
  it('takes the ops about portals and leaves the lights to their own', () => {
    const lights: EditOp = { kind: 'lightsAdded', lights: [] };

    expect([ADDED, REMOVED, CHANGED].every(isPortalOp)).toBe(true);
    expect(isPortalOp(lights)).toBe(false);
  });
});
