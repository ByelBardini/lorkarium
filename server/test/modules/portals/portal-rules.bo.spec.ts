import { PLAN_LIMITS, type PlanLimits } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { PortalRulesBo } from '../../../src/modules/portals/portal-rules.bo';
import { TOWER_STAIRS_ID, towerStairs } from '../../support/portals-factories';

const SCENE = { widthCells: 20, heightCells: 12 };
const IMAGE_ID = '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c1d';

function rulesOn(plan: PlanLimits = PLAN_LIMITS.narrador): PortalRulesBo {
  return new PortalRulesBo({ scene: SCENE, limit: 20, plan });
}

function endAt(col: number, row: number, width = 1, height = 1) {
  return { col, row, width, height, imageAssetId: null };
}

describe('PortalRulesBo', () => {
  describe('place', () => {
    it('two ends inside the scene and apart pass, even touching its last cell', () => {
      expect(() => rulesOn().place({ a: endAt(18, 11, 2, 1), b: endAt(0, 0) })).not.toThrow();
    });

    it.each([
      ['A', { a: endAt(19, 4, 2, 1), b: endAt(0, 0) }, '2×1 at (19, 4)'],
      ['B', { a: endAt(0, 0), b: endAt(5, 10, 1, 3) }, '1×3 at (5, 10)'],
    ])('end %s past the edge is OUT_OF_SCENE citing it and the scene', (_end, ends, shown) => {
      expect(() => rulesOn().place(ends)).toThrow(
        expect.objectContaining({
          code: 'OUT_OF_SCENE',
          message: expect.stringContaining(`${shown} does not fit the 20×12 scene`),
        }),
      );
    });

    it('ends sharing a cell are PORTAL_ENDS_OVERLAP citing both areas', () => {
      expect(() => rulesOn().place({ a: endAt(3, 4, 2, 1), b: endAt(4, 3, 1, 3) })).toThrow(
        expect.objectContaining({
          code: 'PORTAL_ENDS_OVERLAP',
          message: expect.stringMatching(/2×1 at \(3, 4\).*1×3 at \(4, 3\)/),
        }),
      );
    });

    it('ends edge to edge pass', () => {
      expect(() => rulesOn().place({ a: endAt(3, 4, 2, 1), b: endAt(5, 4) })).not.toThrow();
    });
  });

  describe('admit', () => {
    it('the 5th pair fits the narrador and the 6th is PLAN_LIMIT portals', () => {
      expect(() => rulesOn().admit(4)).not.toThrow();
      expect(() => rulesOn().admit(5)).toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', resource: 'portals', reason: 'room' }),
      );
    });

    it.each([PLAN_LIMITS.lenda, PLAN_LIMITS.amigo_do_dono])(
      'on $plan the 20th pair fits and the 21st is the technical PORTAL_LIMIT',
      (plan) => {
        expect(() => rulesOn(plan).admit(19)).not.toThrow();
        expect(() => rulesOn(plan).admit(20)).toThrow(
          expect.objectContaining({ code: 'PORTAL_LIMIT', total: 21, limit: 20 }),
        );
      },
    );
  });

  describe('past the plan', () => {
    it('the 5th pair of the narrador is configurable and the 6th read only', () => {
      expect(() => rulesOn().requireConfigurable(0, 4)).not.toThrow();
      expect(() => rulesOn().requireConfigurable(0, 5)).toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', resource: 'portals', reason: 'readOnly' }),
      );
    });

    it('a pair on the 16th grid of the narrador is read only by the grid', () => {
      expect(() => rulesOn().requireConfigurable(14, 0)).not.toThrow();
      expect(() => rulesOn().requireConfigurable(15, 0)).toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', resource: 'scenes', reason: 'readOnly' }),
      );
    });
  });

  describe('requireColor', () => {
    const noCustomColor = { ...PLAN_LIMITS.narrador, customColor: false };

    it('a new hex without custom colors in the plan is PLAN_LIMIT customColor', () => {
      expect(() => rulesOn(noCustomColor).requireColor('#336699', '#aa3300')).toThrow(
        expect.objectContaining({ code: 'PLAN_LIMIT', resource: 'customColor' }),
      );
    });

    it('the hex the pair already wears, and a name of the palette, pass on that plan', () => {
      expect(() => rulesOn(noCustomColor).requireColor('#336699', '#336699')).not.toThrow();
      expect(() => rulesOn(noCustomColor).requireColor('moss', '#336699')).not.toThrow();
    });
  });

  describe('requireContent', () => {
    it('no precondition, or the content the pair has, passes', () => {
      const rules = rulesOn();

      expect(() => rules.requireContent(TOWER_STAIRS_ID, undefined, towerStairs())).not.toThrow();
      expect(() =>
        rules.requireContent(TOWER_STAIRS_ID, towerStairs(), towerStairs()),
      ).not.toThrow();
    });

    const { a, b } = towerStairs();
    it.each([
      ['name', { name: 'Alçapão' }],
      ['absent name', { name: null }],
      ['color', { color: 'moss' as const }],
      ['A col', { a: { ...a, col: 2 } }],
      ['A row', { a: { ...a, row: 5 } }],
      ['A width', { a: { ...a, width: 1 } }],
      ['A height', { a: { ...a, height: 2 } }],
      ['A image', { a: { ...a, imageAssetId: IMAGE_ID } }],
      ['B col', { b: { ...b, col: 11 } }],
      ['B image', { b: { ...b, imageAssetId: IMAGE_ID } }],
    ])('another %s is STALE_UNDO', (_field, change) => {
      expect(() =>
        rulesOn().requireContent(TOWER_STAIRS_ID, towerStairs(change), towerStairs()),
      ).toThrow(
        expect.objectContaining({
          code: 'STALE_UNDO',
          message: expect.stringContaining(TOWER_STAIRS_ID),
        }),
      );
    });

    it('a pair named "null" is not the unnamed one', () => {
      expect(() =>
        rulesOn().requireContent(
          TOWER_STAIRS_ID,
          towerStairs({ name: null }),
          towerStairs({ name: 'null' }),
        ),
      ).toThrow(expect.objectContaining({ code: 'STALE_UNDO' }));
    });
  });
});
