import type {
  CustomDiceCatalogDto,
  SheetFrameCustomDiceDto,
  SheetFrameRequestDto,
} from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import type { DiceCommands } from '@/services/dice-commands';
import type { CustomDiceStore } from '@/stores/custom-dice-store';
import { refusedWith, type SheetBridgeAnswer } from './sheet-bridge-answer';

export type SheetChoiceRequest = Extract<SheetFrameRequestDto, { type: 'dice.choose' }>;

/** The table's custom dice as the frame reads them: symbols and dice (id, code, lock) whole,
 *  each face without its image (the frame gets no bytes it did not ask for).
 *
 *  Example: `frameCustomDiceOf(store.getState().catalog) // { symbols, dice: [{ id, code: 'F', faces: [{ label: '+', options }] }] }` */
export function frameCustomDiceOf(catalog: CustomDiceCatalogDto): SheetFrameCustomDiceDto {
  const dice = catalog.dice.map((die) => ({
    ...die,
    faces: die.faces.map(({ label, options }) => ({ label, options })),
  }));
  return { symbols: catalog.symbols, dice };
}

/** Sends the sheet's picks of one roll as `dice:choose` of the table and answers each part's
 *  final tally; a refusal keeps the server's reason as the code, citing the roll.
 *
 *  Example: `await chooseForSheet(dice, campaignId, { type: 'dice.choose', requestId: '1', rollId, picks })` */
export async function chooseForSheet(
  dice: Pick<DiceCommands, 'choose'>,
  campaignId: string,
  request: SheetChoiceRequest,
): Promise<SheetBridgeAnswer> {
  const result = await dice.choose(campaignId, request.rollId, request.picks);
  if (result.ok) return { ok: true, value: { parts: result.parts } };
  const { kind } = result.failure;
  return refusedWith(
    kind.toUpperCase(),
    `dice.choose of roll ${request.rollId} refused with ${kind}`,
  );
}

const NO_CATALOG = 'dice.custom.list: the table’s custom dice could not be read';

/** Answers `dice.custom.list` from the table's shared catalog store: read once if nobody did,
 *  waited for while it loads; `null` (no catalog here) or a failed read is UNAVAILABLE.
 *
 *  Example: `await listForSheet(customDiceStoreOf(sources, campaignId))` */
export async function listForSheet(
  store: StoreApi<CustomDiceStore> | null,
): Promise<SheetBridgeAnswer> {
  if (store === null) return refusedWith('UNAVAILABLE', NO_CATALOG);
  const settled = await settledCatalogOf(store);
  if (settled.status !== 'ready') return refusedWith('UNAVAILABLE', NO_CATALOG);
  return { ok: true, value: frameCustomDiceOf(settled.catalog) };
}

async function settledCatalogOf(store: StoreApi<CustomDiceStore>): Promise<CustomDiceStore> {
  if (store.getState().status === 'idle') await store.getState().load();
  if (store.getState().status !== 'loading') return store.getState();
  return new Promise((resolve) => {
    const stop = store.subscribe((state) => {
      if (state.status === 'loading') return;
      stop();
      resolve(state);
    });
  });
}
