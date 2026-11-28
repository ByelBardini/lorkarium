import { BAR_PHASES_MAX, barPhasesDto, type BarPhaseDto } from '@lorkarium/contracts';

export const PHASE_IMAGE_PROBLEM = 'Escolha a imagem da fase.';
export const PHASE_PERCENT_PROBLEM = 'Use uma porcentagem de 0 a 100.';
export const PHASE_REPEATED_PROBLEM = 'Duas fases com a mesma porcentagem.';

/** The phases as sent, or the first problem a save must point at. */
export type BarPhasesResult =
  Readonly<{ ok: true; phases: BarPhaseDto[] }> | Readonly<{ ok: false; error: string }>;

const STEP = 25;

/** Whether "Nova fase" still fits: the plan's ceiling (`max`), never past the technical 8.
 *
 *  Example: `canAddPhase(phases, 4) // false with 4` */
export function canAddPhase(phases: readonly BarPhaseDto[], max: number): boolean {
  return phases.length < Math.min(max, BAR_PHASES_MAX);
}

/** "Nova fase": a quarter below the lowest one (the first is "up to 50%"), not yet with an image.
 *
 *  Example: `addPhase([{ upTo: 50, imageAssetId: hurt }]) // […, { upTo: 25, imageAssetId: null }]` */
export function addPhase(phases: readonly BarPhaseDto[]): BarPhaseDto[] {
  const lowest = Math.min(...phases.map(({ upTo }) => upTo), 50 + STEP);
  const upTo = Math.max(lowest - STEP, 0);
  return [...phases, { upTo, imageAssetId: null }];
}

/** One phase changed (its percent as typed, `NaN` when empty, or its image).
 *
 *  Example: `patchPhase(phases, 0, { upTo: 40 })` */
export function patchPhase(
  phases: readonly BarPhaseDto[],
  index: number,
  patch: Partial<BarPhaseDto>,
): BarPhaseDto[] {
  return phases.map((phase, at) => (at === index ? { ...phase, ...patch } : phase));
}

/** "Remover fase".
 *
 *  Example: `removePhase(phases, 1).length // one less` */
export function removePhase(phases: readonly BarPhaseDto[], index: number): BarPhaseDto[] {
  return phases.filter((_, at) => at !== index);
}

/** The band each phase covers, highest first: "31% a 75%", and the lowest "até 30%".
 *
 *  Example: `phaseBandText(phases, 0) // '31% a 75%'` */
export function phaseBandText(phases: readonly BarPhaseDto[], index: number): string {
  const phase = phases[index];
  if (!phase || !Number.isInteger(phase.upTo)) return '';
  const below = phases
    .map(({ upTo }) => upTo)
    .filter((upTo) => Number.isInteger(upTo) && upTo < phase.upTo);
  if (below.length === 0) return `até ${phase.upTo}%`;
  return `${Math.max(...below) + 1}% a ${phase.upTo}%`;
}

/** Above the highest phase the token shows its usual art: "acima de 75%" (`null` with none).
 *
 *  Example: `usualArtText([{ upTo: 75, imageAssetId }]) // 'acima de 75%'` */
export function usualArtText(phases: readonly BarPhaseDto[]): string | null {
  const thresholds = phases.map(({ upTo }) => upTo).filter((upTo) => Number.isInteger(upTo));
  if (thresholds.length === 0) return null;
  return `acima de ${Math.max(...thresholds)}%`;
}

/** The list → the phases to send, by the same DTO as the server, highest first; a phase without
 *  an image, a percent out of 0–100 or a repeated one is refused with what to fix.
 *
 *  Example: `const result = parseBarPhases(form.barPhases); if (result.ok) edit.barPhases = result.phases` */
export function parseBarPhases(phases: readonly BarPhaseDto[]): BarPhasesResult {
  if (phases.some(({ imageAssetId }) => imageAssetId === null)) {
    return { ok: false, error: PHASE_IMAGE_PROBLEM };
  }
  const parsed = barPhasesDto.safeParse(phases);
  if (parsed.success) return { ok: true, phases: [...parsed.data].sort((a, b) => b.upTo - a.upTo) };
  const repeated = parsed.error.issues.some(({ code }) => code === 'custom');
  return { ok: false, error: repeated ? PHASE_REPEATED_PROBLEM : PHASE_PERCENT_PROBLEM };
}
