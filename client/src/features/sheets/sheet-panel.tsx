import type { SheetConsoleMessageDto, SheetTemplateCodeDto } from '@lorkarium/contracts';
import { useCallback, useEffect } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { Button } from '@/components/ui/button';
import { rollAspectOf } from '@/lib/dice-tray';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { DiceCommands } from '@/services/dice-commands';
import type { AssetsApi } from '@/services/assets-api';
import type { SheetCommands } from '@/services/sheet-commands';
import type { SheetTemplateAssetReader } from '@/services/sheet-templates-api';
import type { SheetsApi } from '@/services/sheets-api';
import type { SheetCharacterCommands } from '@/sheet-sandbox/sheet-bridge-character';
import type { SheetDocumentSources } from '@/sheet-sandbox/sheet-bridge-documents';
import type { SheetTrayTarget } from '@/sheet-sandbox/sheet-bridge-tray';
import { createSheetBridgeHost } from '@/sheet-sandbox/sheet-bridge-host';
import { consoleEntryOf, type SheetConsoleSink } from '@/sheet-sandbox/sheet-console';
import type { SheetChannel } from '@/sheet-sandbox/sheet-frame';
import { isSpareSheet } from '@/lib/sheet-holder';
import type { SheetHolderSource, SheetTokenSource } from '@/sheet-sandbox/sheet-token-source';
import { customDiceStoreOf, type CustomDiceSources } from '@/stores/custom-dice-store';
import type { SheetStoreState } from '@/stores/sheet-store';
import {
  sheetViewSlotOf,
  type SheetViewSlot,
  type SheetViewStore,
} from '@/stores/sheet-view-store';
import { pressShiftKey } from './press-shift-key';
import { SheetConsoleButton } from './sheet-console-button';
import { SheetFrameChrome } from './sheet-frame-chrome';
import { SheetSandboxView } from './sheet-sandbox-view';
import { useSheetScriptsNotice } from './sheet-scripts-gate';
import { useSheetAssetData, type SheetAssetLoad } from './use-sheet-asset-data';
import { useSheetConsole, type SheetConsoleModel } from './use-sheet-console';

/** What the panel's bridge turns the frame's requests into. */
export type SheetPanelServices = Readonly<{
  sheetsApi: Pick<SheetsApi, 'image' | 'uploadImage' | 'createBar'>;
  sheetCommands: SheetCommands;
  /** The character's `character:update` (the sheet's AC, DC and portrait). */
  boardCommands: SheetCharacterCommands;
  /** Where the sheet's new portrait goes up (a `token` image). */
  assets: Pick<AssetsApi, 'upload'>;
  /** Where `documents.*` reads the table's public documents. */
  documents: SheetDocumentSources;
  dice: DiceCommands;
  /** Where `dice.custom.list` reads the table's custom dice; absent = UNAVAILABLE. */
  customDice?: CustomDiceSources;
  clock: InteractionClock;
  /** The clock of the console's lines (the master's mark). */
  now?: () => Date;
  /** Where the template's fonts and images are read from, to embed them in the frame. */
  templateAssets?: SheetTemplateAssetReader;
  /** The page's view states (`lorkarium.view`), so a remounted frame finds its own; absent =
   *  each frame starts with none. */
  sheetViews?: StoreApi<SheetViewStore>;
}>;

export type SheetPanelProps = Readonly<{
  campaignId: string;
  /** "Ficha · Lyra". */
  title: string;
  store: StoreApi<SheetStoreState>;
  /** The sheet's holder in the room (its token, or its character); `null` until the table and
   *  the sheet are known (and for a sheet nobody holds, which the frame sees with `token: null`). */
  tokens: SheetHolderSource | null;
  services: SheetPanelServices;
  /** The room's tray and saved rolls of who looks; `null`/absent = none (a spectator). */
  diceTray?: SheetTrayTarget | null;
  compact?: boolean;
  onOpenWindow?: () => void;
  onClose?: () => void;
  createChannel?: () => SheetChannel;
}>;

/** One sheet in the room: the app's frame around the sandboxed frame, the bridge on its port and
 *  the watchdog. Mounting again (the window, back to the tab) makes a new frame and reads the
 *  sheet again from the server; losing the token's control reads it again too, and a sheet the
 *  reader may no longer see goes away (the workspace says why). A sheet given to someone else, or
 *  taken from its holder, while open gets a new frame on the new holder. Whoever manages the
 *  sheet (the master) gets the frame's console in the header; nobody else's frame sends it.
 *
 *  Example: `<SheetPanel campaignId={id} title="Ficha · Lyra" store={entry.store} tokens={source} services={deps} />` */
export function SheetPanel(props: SheetPanelProps): React.JSX.Element {
  const { store } = props;
  const status = useStore(store, (state) => state.status);
  const template = useStore(store, (state) => state.template);
  const canEdit = useStore(store, (state) => state.sheet?.canEdit ?? false);
  const holder = useStore(store, (state) => holderOf(state.sheet));
  const canManage = useStore(store, (state) => state.sheet?.canManage ?? false);
  useReadAgainOnMount(store);
  useReadAgainOnControlLoss(store, props.tokens);
  const sheetConsole = useTemplateConsole(template);
  const onConsole = useConsoleSink(canManage ? template : null, sheetConsole, props.services.now);
  const scriptsOff = useSheetScriptsNotice(template);
  const connect = useBridgeOf(props, holder === NOBODY, onConsole, scriptsOff);
  const assetLoad = useSheetAssetData(
    props.services.templateAssets,
    template?.manifest.assets ?? NO_DECLARED_ASSETS,
  );
  return (
    <SheetFrameChrome
      title={props.title}
      templateName={template?.name ?? null}
      canEdit={canEdit}
      compact={props.compact}
      onOpenWindow={props.onOpenWindow}
      onClose={props.onClose}
      tools={
        canManage && <SheetConsoleButton log={sheetConsole.log} onClear={sheetConsole.clear} />
      }
    >
      {status === 'ready' && template && assetLoad.status === 'ready' ? (
        <SheetSandboxView
          key={holderKeyOf(holder, props.tokens)}
          code={template}
          assets={assetLoad.assets}
          title={props.title}
          clock={props.services.clock}
          connect={connect}
          scripts={scriptsOff === undefined}
          createChannel={props.createChannel}
        />
      ) : status === 'ready' && template ? (
        <SheetAssetsState load={assetLoad} />
      ) : (
        <SheetLoadState status={status} onRetry={() => void store.getState().load()} />
      )}
    </SheetFrameChrome>
  );
}

const NOBODY = 'nobody';
const NO_DECLARED_ASSETS: readonly [] = [];

function SheetAssetsState({ load }: Readonly<{ load: SheetAssetLoad }>): React.JSX.Element {
  if (load.status === 'failed')
    return (
      <p role="alert" className="p-5 text-sm text-destructive-text">
        {`Não deu para ler o asset "${load.path}" do modelo. Recarregue a ficha.`}
      </p>
    );
  return (
    <p role="status" className="p-5 text-sm text-muted-foreground">
      Carregando as fontes e imagens da ficha…
    </p>
  );
}

// Who holds the sheet, as a key: `undefined` while the sheet is not read yet.
function holderOf(sheet: SheetStoreState['sheet']): string | undefined {
  if (!sheet) return undefined;
  if (isSpareSheet(sheet)) return NOBODY;
  return sheet.memberId !== null ? `character:${sheet.memberId}` : `token:${sheet.tokenId}`;
}

// The host never swaps its token source: a new holder (or the room's source arriving) is a new
// frame, so the key names the source the bridge was built on.
function holderKeyOf(holder: string | undefined, tokens: SheetHolderSource | null): string {
  if (holder === NOBODY) return NOBODY;
  return tokens && holder ? holder : 'waiting';
}

// A new version of the template is a new frame: the old frame's lines are stale.
function useTemplateConsole(template: SheetTemplateCodeDto | null): SheetConsoleModel {
  const sheetConsole = useSheetConsole();
  const { clear } = sheetConsole;
  const version = template?.version;
  useEffect(() => clear(), [version, clear]);
  return sheetConsole;
}

const wallNow = (): Date => new Date();

// The lines are placed against the code the frame runs; a player's bridge gets no sink at all.
function useConsoleSink(
  template: SheetTemplateCodeDto | null,
  sheetConsole: SheetConsoleModel,
  now: () => Date = wallNow,
): SheetConsoleSink | undefined {
  const { append } = sheetConsole;
  const sink = useCallback(
    (message: SheetConsoleMessageDto) => {
      if (template) append(consoleEntryOf(message, template, now()));
    },
    [template, append, now],
  );
  return template ? sink : undefined;
}

function useBridgeOf(
  props: SheetPanelProps,
  holderless: boolean,
  onConsole: SheetConsoleSink | undefined,
  notice: string | undefined,
) {
  const { campaignId, store, tokens, services, diceTray } = props;
  return useCallback(
    (port: MessagePort, onReady: () => void) =>
      createSheetBridgeHost({
        port,
        campaignId,
        sheet: store,
        token: tokenSourceOf(holderless, tokens),
        images: services.sheetsApi,
        commands: services.sheetCommands,
        characters: services.boardCommands,
        assets: services.assets,
        documents: services.documents,
        dice: services.dice,
        clock: services.clock,
        diceAspect: () => rollAspectOf({ width: window.innerWidth, height: window.innerHeight }),
        diceTray,
        customDice: services.customDice && customDiceStoreOf(services.customDice, campaignId),
        onReady,
        onConsole,
        notice,
        view: viewSlotOf(services.sheetViews, campaignId, store),
        onShortcut: (key) => pressShiftKey(key),
      }),
    [campaignId, store, tokens, services, diceTray, holderless, onConsole, notice],
  );
}

function viewSlotOf(
  views: StoreApi<SheetViewStore> | undefined,
  campaignId: string,
  store: StoreApi<SheetStoreState>,
): SheetViewSlot | undefined {
  const sheetId = store.getState().sheet?.id;
  if (!views || sheetId === undefined) return undefined;
  return sheetViewSlotOf(views, campaignId, sheetId);
}

const NO_TOKEN: SheetHolderSource = { current: () => null, subscribe: () => () => undefined };

// `null` only for a sheet nobody holds; a held one whose token is not here yet is loading.
function tokenSourceOf(
  holderless: boolean,
  tokens: SheetHolderSource | null,
): SheetTokenSource | null {
  if (holderless) return null;
  return tokens ?? NO_TOKEN;
}

// The first mount follows the workspace's own read; every later one (the window) reads again.
function useReadAgainOnMount(store: StoreApi<SheetStoreState>): void {
  useEffect(() => {
    if (store.getState().status === 'ready') void store.getState().load();
  }, [store]);
}

// No event says "you lost the control": the token arriving without it does, and the server
// answers the read again (404 for a `controllers` sheet, read-only for a `table` one).
function useReadAgainOnControlLoss(
  store: StoreApi<SheetStoreState>,
  tokens: SheetHolderSource | null,
): void {
  useEffect(() => {
    if (!tokens) return;
    let controlled = tokens.current()?.canControl ?? false;
    return tokens.subscribe(() => {
      const now = tokens.current()?.canControl ?? controlled;
      if (controlled && !now) void store.getState().load();
      controlled = now;
    });
  }, [store, tokens]);
}

function SheetLoadState({
  status,
  onRetry,
}: Readonly<{ status: SheetStoreState['status']; onRetry: () => void }>): React.JSX.Element {
  if (status !== 'failed') {
    return (
      <p role="status" className="px-5 py-4 text-sm text-muted-foreground">
        Carregando ficha…
      </p>
    );
  }
  return (
    <div role="alert" className="flex items-center gap-3 px-5 py-4 text-sm">
      <p className="flex-1 text-destructive-text">Não foi possível abrir a ficha.</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}
