import type { TokenPhaseImageDto, TokenPhaseImagesChangedDto } from '@lorkarium/contracts';
import { barPhaseImageOf, phaseListOf } from '@lorkarium/game-core';
import type { BoardPublisherPort, GridEvent } from '../scenes/board-publisher.port';
import type { GridEventBase } from '../scenes/locked-scene';
import { cutsOf, entriesSeenBy, type TokenVeil } from './token-veil.mapper';
import type { TokenRow } from './tokens.dao';

/** What decides the phase image of a token: its main bar, the form it shows and the phases. */
export type PhaseSource = Readonly<{
  token: Pick<TokenRow['token'], 'id' | 'activeFormId'>;
  bars: readonly Readonly<{ position: number; current: number; max: number }>[];
  forms: readonly Readonly<{ id: string; phases: TokenRow['barPhases'] }>[];
  barPhases: TokenRow['barPhases'];
}>;

/** The image of the phase a token is in (`null` = its usual art): the main bar (position 0)
 *  against the phases of the form it shows, or its own without one. The same for every audience.
 *
 *  Example: `tokenPhaseImageOf(dragonAt40) // the "Ferido" asset` */
export function tokenPhaseImageOf(row: PhaseSource): string | null {
  const main = row.bars.find(({ position }) => position === 0);
  const phases = phaseListOf({
    activeFormId: row.token.activeFormId,
    forms: row.forms,
    tokenPhases: row.barPhases,
  });
  return barPhaseImageOf(main, phases);
}

/** The tokens whose phase image differs between two readings of them (matched by id; a token
 *  only in `before` or only in `after` is left out: its own event tells it whole).
 *
 *  Example: `phaseImageChangesOf([dragonAt60], [dragonAt40]) // [{ tokenId, phaseImageAssetId: hurt }]` */
export function phaseImageChangesOf(
  before: readonly PhaseSource[],
  after: readonly PhaseSource[],
): TokenPhaseImageDto[] {
  const was = new Map(before.map((row) => [row.token.id, tokenPhaseImageOf(row)]));
  return after.flatMap((row) => {
    if (!was.has(row.token.id)) return [];
    const phaseImageAssetId = tokenPhaseImageOf(row);
    if (was.get(row.token.id) === phaseImageAssetId) return [];
    return [{ tokenId: row.token.id, phaseImageAssetId }];
  });
}

/** One `token:phaseImagesChanged` in the version of the write (the client takes it at its own
 *  version, after the write's event), cut by the veil; no change, no event.
 *
 *  Example: `publishPhaseImages(publisher, base, phaseImageChangesOf([before], [after]), veil)` */
export function publishPhaseImages(
  publisher: Pick<BoardPublisherPort, 'tokenPhaseImagesChanged'>,
  base: GridEventBase,
  changes: readonly TokenPhaseImageDto[],
  veil: TokenVeil,
): void {
  if (changes.length === 0) return;
  const event: GridEvent<TokenPhaseImagesChangedDto> = { ...base, changes: [...changes] };
  publisher.tokenPhaseImagesChanged(event, cutsOf(event, veil, entriesSeenBy('changes')));
}

/** The row as it reads once it shows `activeFormId` (a form switch, or none after an edit by hand).
 *
 *  Example: `phaseImageChangesOf([row], [showing(row, wolf.id)])` */
export function showing<Row extends PhaseSource>(row: Row, activeFormId: string | null): Row {
  return { ...row, token: { ...row.token, activeFormId } };
}

/** Whether any list of phases hangs on the token (its own or a form's): a write that may clear
 *  the shown form only rereads the tokens when one has.
 *
 *  Example: `rows.some(holdsPhases)` */
export function holdsPhases(row: Pick<PhaseSource, 'forms' | 'barPhases'>): boolean {
  return row.barPhases.length > 0 || row.forms.some(({ phases }) => phases.length > 0);
}

/** The phase images a write changed on `rows`, reread after it only when one holds phases.
 *
 *  Example: `await phaseImagesAfter(rows, () => tokensIn(daos, scene, campaignId, ids))` */
export async function phaseImagesAfter(
  rows: readonly PhaseSource[],
  reread: () => Promise<readonly PhaseSource[]>,
): Promise<TokenPhaseImageDto[]> {
  if (!rows.some(holdsPhases)) return [];
  return phaseImageChangesOf(rows, await reread());
}
