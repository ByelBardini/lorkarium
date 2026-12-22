import type { PlanLimits } from '@lorkarium/contracts';
import {
  footprintFits,
  portalArea,
  portalPairFits,
  type SceneSize,
  type TokenBox,
} from '@lorkarium/game-core';
import { StaleUndoError } from '../board/board.error';
import { CustomColorPlanBo } from '../plans/custom-color-plan.bo';
import { PlanLimitsBo } from '../plans/plan-limits.bo';
import {
  PortalEndsOverlapError,
  PortalLimitError,
  PortalOutOfSceneError,
  areaShown,
} from './portals.error';

export type PortalRulesState = Readonly<{
  scene: SceneSize;
  /** `PORTALS_PER_SCENE_MAX`, passed in: the BO does not read the contract. */
  limit: number;
  /** The table's effective limits (its owner's plan): `maxPortals` per scene, and the other checks
   *  a portal command runs. */
  plan: PlanLimits;
}>;

type PortalEndContent = TokenBox & Readonly<{ imageAssetId: string | null }>;

/** What the master sets on a pair: everything but whether it is hidden. */
export type PortalContent = Readonly<{
  name: string | null;
  color: string;
  a: PortalEndContent;
  b: PortalEndContent;
}>;

/** The rules of a portal pair on its scene: both ends inside it and apart, at most so many pairs
 *  (the table's plan, then the technical ceiling), and an undo finds the pair as it left it.
 *
 *  Example: `new PortalRulesBo({ scene, limit: 20, plan }).place(command.portal)` */
export class PortalRulesBo {
  constructor(private readonly state: PortalRulesState) {}

  /** The table's effective limits the rule was built with. */
  get plan(): PlanLimits {
    return this.state.plan;
  }

  /** Refuses an end past the edge (OUT_OF_SCENE) and two ends that share a cell.
   *
   *  Example: `rules.place({ a: command.portal.a, b: command.portal.b })` */
  place(ends: Readonly<{ a: TokenBox; b: TokenBox }>): void {
    const { scene } = this.state;
    const a = portalArea(ends.a);
    const b = portalArea(ends.b);
    if (portalPairFits(a, b, scene)) return;
    const outside = [a, b].find((end) => !footprintFits(scene, end, end));
    if (outside) throw new PortalOutOfSceneError(outside, scene);
    throw new PortalEndsOverlapError(a, b);
  }

  /** One more pair on a scene that has `stored`: past the plan is PLAN_LIMIT `portals`; past the
   *  technical ceiling, PORTAL_LIMIT.
   *
   *  Example: `rules.admit(await portals.countOfScene(scene.id))` */
  admit(stored: number): void {
    PlanLimitsBo.requireRoom('portals', stored, 1, this.state.plan);
    const total = stored + 1;
    if (total > this.state.limit) throw new PortalLimitError(total, this.state.limit);
  }

  /** New content for the pair of `portalRank` on the grid of `sceneRank` (both from 0): past the
   *  plan the grid (`scenes`) or the pair (`portals`) is read only. Hiding, showing and deleting
   *  never pass through here.
   *
   *  Example: `rules.requireConfigurable(sceneRank, row.rank)` */
  requireConfigurable(sceneRank: number, portalRank: number): void {
    this.requireSceneConfigurable(sceneRank);
    PlanLimitsBo.requireEditable('portals', portalRank, this.state.plan);
  }

  /** A pair placed on the grid of `sceneRank`: a grid past the plan keeps its pairs as they are.
   *
   *  Example: `rules.requireSceneConfigurable(3) // PLAN_LIMIT scenes on a free table` */
  requireSceneConfigurable(sceneRank: number): void {
    PlanLimitsBo.requireEditable('scenes', sceneRank, this.state.plan);
  }

  /** A hex needs custom colors in the plan, unless it is the one the pair already wears (`held`).
   *
   *  Example: `rules.requireColor(command.portal.color, row.color)` */
  requireColor(sent: string, held?: string): void {
    CustomColorPlanBo.requirePaletteUnlessHeld([sent], [held], this.state.plan);
  }

  /** No `expected` (a normal command) always passes; any field apart is STALE_UNDO.
   *
   *  Example: `rules.requireContent(row.id, command.expect, toPortalContentDto(row))` */
  requireContent(
    portalId: string,
    expected: PortalContent | undefined,
    actual: PortalContent,
  ): void {
    if (!expected || contentShown(expected) === contentShown(actual)) return;
    throw new StaleUndoError(`portal ${portalId}`, contentShown(expected), contentShown(actual));
  }
}

// Cites every field, so two contents are the same exactly when they read the same.
function contentShown({ name, color, a, b }: PortalContent): string {
  return `${JSON.stringify(name)} in ${color}, A ${endShown(a)}, B ${endShown(b)}`;
}

function endShown(end: PortalEndContent): string {
  return `${areaShown(end)} with image ${end.imageAssetId ?? 'none'}`;
}
