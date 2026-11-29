import { barPhaseLimitsOf, type PlanLimits } from '@lorkarium/contracts';
import { effectiveLimitsOf } from '../plans/plan-limits.bo';
import type { AddressedSceneRow } from '../scenes/scenes.dao';
import { TokenPlanBo, type TokenPlanSent } from './token-plan.bo';
import type { TokenWriteDaos } from './token-transaction';

/** The plan of a token command whose phases may need the editor's own plan: the table's, and,
 *  only when some list sent passes the table's ceiling of phases, the greater of the table's and
 *  the editor's (read in the transaction, never from the connection). A command that sends no
 *  phase over the table's ceiling reads nothing more.
 *
 *  Example: `(await tokenPhasePlanOf(daos, scene, userId, sent)).requireNew(sent)` */
export async function tokenPhasePlanOf(
  daos: Pick<TokenWriteDaos, 'accountPlans'>,
  scene: Pick<AddressedSceneRow, 'owner'>,
  editorId: string,
  sent: readonly TokenPlanSent[],
): Promise<TokenPlanBo> {
  const table = effectiveLimitsOf(scene.owner);
  if (!sent.some((each) => passesTablePhases(table, each))) return new TokenPlanBo(table);
  const editor = await daos.accountPlans.findPlan(editorId);
  const personal = editor ? effectiveLimitsOf(editor).plan : 'free';
  return new TokenPlanBo(table, barPhaseLimitsOf(table, personal));
}

function passesTablePhases(table: PlanLimits, sent: TokenPlanSent): boolean {
  const counts = [sent.barPhases ?? 0, ...(sent.formPhases ?? []).map(({ phases }) => phases)];
  return counts.some((count) => count > table.maxBarPhasesPerList);
}
