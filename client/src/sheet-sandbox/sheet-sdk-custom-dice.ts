import type {
  SheetFrameChoice,
  SheetFrameChoicePick,
  SheetFrameCustomDiceCatalog,
} from './sheet-sdk-shapes';

/** The SDK's request to the host (a JSON copy of `fieldsOf()`), answered `result` or `error`. */
export type SheetFrameRequester = <T>(type: string, fieldsOf: () => object) => Promise<T>;

/** `lorkarium.dice.choose` and `lorkarium.dice.custom` as the bootstrap mounts them, and
 *  `valueOf`: the dice answers (a roll, the tray's roll, a choice, the catalog) as the author gets
 *  them, or `undefined` for any other value. */
export interface SheetFrameDiceCalls {
  choose(rollId: string, picks: ReadonlyArray<SheetFrameChoicePick>): Promise<SheetFrameChoice>;
  readonly custom: { list(): Promise<SheetFrameCustomDiceCatalog> };
  valueOf(found: object): unknown;
}

/** Builds the dice calls over the SDK's `request`. */
export type SheetFrameDiceCallsFactory = (request: SheetFrameRequester) => SheetFrameDiceCalls;

// Serialized by `toString` into the srcdoc, like the bootstrap: it may reference nothing outside
// its own body. Out of the bootstrap only so that file stays under 500 lines. JSON and freeze are
// captured as the frame starts, before the author's code could replace them. The host's DTO is
// the one that counts; this only checks the shape enough to tell the answers apart.
function createFrameDiceCalls(request: SheetFrameRequester): SheetFrameDiceCalls {
  const parse = JSON.parse;
  const stringify = JSON.stringify;
  const freeze = Object.freeze;
  const isArray = Array.isArray;
  const isInteger = Number.isInteger;

  function frozen(_key: string, value: unknown): unknown {
    return typeof value === 'object' && value !== null ? freeze(value) : value;
  }

  // A fresh copy, frozen all the way down: the author cannot bend a later answer through it.
  function copyOf<T>(value: unknown): T {
    return parse(stringify(value), frozen) as T;
  }

  function isDie(die: unknown): boolean {
    const found = die as { sides?: unknown; value?: unknown; status?: unknown } | null;
    if (typeof found !== 'object' || found === null) return false;
    return isInteger(found.sides) && isInteger(found.value) && typeof found.status === 'string';
  }

  function rollValueOf(found: object): unknown {
    const { rollId, expression, total, dice, tally } = found as Record<string, unknown>;
    if (typeof expression !== 'string' || !isInteger(total) || !isArray(dice)) return undefined;
    if (!dice.every(isDie)) return undefined;
    return copyOf({ rollId, expression, total, dice: dice.map(dieFieldsOf), tally });
  }

  // Only the fields the author reads: nothing else the host may carry leaks through.
  function dieFieldsOf(die: Record<string, unknown>): object {
    const { sides, value, status, success, custom, face } = die;
    return { sides, value, status, success, custom, face };
  }

  // The tray's roll (each part with its label), a choice (a tally per part) and the catalog.
  function groupValueOf(found: object): unknown {
    const { rollId, total, parts, symbols, dice } = found as Record<string, unknown>;
    if (isArray(parts) && isInteger(total)) return copyOf({ rollId, total, parts });
    if (isArray(parts) && total === undefined) return copyOf({ parts });
    if (isArray(symbols) && isArray(dice)) return copyOf({ symbols, dice });
    return undefined;
  }

  return {
    choose: (rollId, picks) => request<SheetFrameChoice>('dice.choose', () => ({ rollId, picks })),
    custom: freeze({
      list: () => request<SheetFrameCustomDiceCatalog>('dice.custom.list', () => ({})),
    }),
    valueOf: (found) => rollValueOf(found) ?? groupValueOf(found),
  };
}

/** The text of `createFrameDiceCalls`, for the bootstrap to embed and call. */
export const SHEET_FRAME_DICE_CALLS_SOURCE: string = createFrameDiceCalls.toString();
