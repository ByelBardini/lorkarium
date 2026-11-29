/** One phase of a token's main bar: from the next threshold up to `upTo`% the token shows
 *  `imageAssetId` instead of its usual art (`null` = the image was deleted: the usual art). */
export type BarPhase = Readonly<{ upTo: number; imageAssetId: string | null }>;

/** The values of the main bar a phase reads (the temp is a shield, not life: it never counts). */
export type PhaseBar = Readonly<{ current: number; max: number }>;

/** The image of the phase the main bar is in, or `null` for the usual art. The bar is at
 *  `current ÷ max`; it is in the phase with the lowest threshold that still holds it ("up to 50%"
 *  includes 50%), above every threshold it is in none, and below the lowest it stays there (zero
 *  and negative included).
 *
 *  Example: `barPhaseImageOf({ current: 40, max: 100 }, [{ upTo: 50, imageAssetId: 'hurt' }]) // 'hurt'` */
export function barPhaseImageOf(
  bar: PhaseBar | undefined,
  phases: readonly BarPhase[],
): string | null {
  phases.forEach((phase) => requirePhasePercent(phase.upTo));
  if (bar === undefined) return null;
  const holding = phases.filter((phase) => isWithin(bar, phase.upTo));
  const lowest = holding.reduce<BarPhase | undefined>(
    (best, phase) => (best === undefined || phase.upTo < best.upTo ? phase : best),
    undefined,
  );
  return lowest?.imageAssetId ?? null;
}

// Cross-multiplied so a third of the bar is not 33.333… against a whole threshold.
function isWithin(bar: PhaseBar, upTo: number): boolean {
  return bar.current * 100 <= upTo * bar.max;
}

function requirePhasePercent(upTo: number): void {
  if (Number.isInteger(upTo) && upTo >= 0 && upTo <= 100) return;
  throw new RangeError(
    `Bar phase threshold ${String(upTo)} is invalid: expected a whole percent from 0 to 100.`,
  );
}

/** What decides which list of phases a token follows: its forms, the one it shows and its own. */
export type PhaseHolder<Phase> = Readonly<{
  activeFormId: string | null;
  forms: readonly Readonly<{ id: string; phases: readonly Phase[] }>[];
  tokenPhases: readonly Phase[];
}>;

/** The phases a token follows now: its own while it shows no form or its base (the first form),
 *  else those of the form it shows (a form without phases has none — it never borrows the token's).
 *
 *  Example: `phaseListOf({ activeFormId: wolf.id, forms: [base, wolf], tokenPhases }) // wolf.phases` */
export function phaseListOf<Phase>(holder: PhaseHolder<Phase>): readonly Phase[] {
  const index = holder.forms.findIndex((form) => form.id === holder.activeFormId);
  // The base (the first form) is the token's own look: it follows the token's list.
  if (index <= 0) return holder.tokenPhases;
  return holder.forms[index]?.phases ?? holder.tokenPhases;
}
