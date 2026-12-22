import {
  PLAN_LIMITS,
  PORTALS_PER_SCENE_MAX,
  type PlanLimits,
  type PortalDto,
  type SceneDto,
} from '@lorkarium/contracts';
import { boardCommandFailureMessage } from '@/features/board/board-messages';
import { OPEN_GATE, planLockGate, type PlanGate } from '@/features/plans/plan-gate';
import { planLimitMessage } from '@/lib/plan-limit-message';

/** What of the grid shown decides whether its pairs may be put and edited. */
export type PortalGrid = Readonly<{
  scene: Pick<SceneDto, 'planLocked'>;
  /** Oldest first, as the board has them. */
  portals: readonly Pick<PortalDto, 'id'>[];
}>;

/** How many pairs the grid takes: the plan's ceiling, or the technical one with no plan known.
 *
 *  Example: `portalCeilingOf(PLAN_LIMITS.narrador) // 5` */
export function portalCeilingOf(limits: PlanLimits | null): number {
  return Math.min(limits?.maxPortals ?? PORTALS_PER_SCENE_MAX, PORTALS_PER_SCENE_MAX);
}

/** Whether one more pair fits the plan with `stored` on the grid; closed, it says the ceiling and
 *  the plan that frees more ("Portais não fazem parte do plano Grátis. …" with none).
 *
 *  Example: `portalRoomGate(PLAN_LIMITS.narrador, 5).open // false` */
export function portalRoomGate(limits: PlanLimits | null, stored: number): PlanGate {
  const ceiling = portalCeilingOf(limits);
  if (stored < ceiling) return OPEN_GATE;
  if (limits === null || ceiling === PLAN_LIMITS.amigo_do_dono.maxPortals) {
    return { open: false, hint: boardCommandFailureMessage('portal_limit') };
  }
  const { plan } = limits;
  return { open: false, hint: planLimitMessage({ resource: 'portals', limit: ceiling, plan }) };
}

/** Whether the master may put another pair on this grid: a grid past the plan takes none.
 *
 *  Example: `const gate = portalCreateGate(limits, state); if (!gate.open) local.say(gate.hint)` */
export function portalCreateGate(
  limits: PlanLimits | null,
  { scene, portals }: PortalGrid,
): PlanGate {
  const grid = planLockGate(limits, 'scenes', scene);
  return grid.open ? portalRoomGate(limits, portals.length) : grid;
}

/** Whether a pair may be edited: the oldest pairs up to the ceiling are, the ones past it are read
 *  only, and so is every pair of a grid past the plan. Hiding and deleting never ask this.
 *
 *  Example: `portalEditGate(PLAN_LIMITS.free, state, portal.id).open // false` */
export function portalEditGate(
  limits: PlanLimits | null,
  { scene, portals }: PortalGrid,
  portalId: string,
): PlanGate {
  const grid = planLockGate(limits, 'scenes', scene);
  if (!grid.open) return grid;
  const rank = portals.findIndex(({ id }) => id === portalId);
  return planLockGate(limits, 'portals', { planLocked: rank >= portalCeilingOf(limits) });
}
