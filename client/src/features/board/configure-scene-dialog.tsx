import type { AssetDto, SceneBackgroundDto, SceneDto, SceneVisionDto } from '@lorkarium/contracts';
import { CircleAlertIcon, LockIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PlanGate } from '@/features/plans/plan-gate';
import { PlanLockSeal } from '@/features/plans/plan-lock-seal';
import { usePlanLock } from '@/features/plans/use-plan-limits';
import { cellsForImage, heightForWidth, isProportional } from '@/lib/scene-proportion';
import type { AssetsApi } from '@/services/assets-api';
import type {
  BoardCommandFailure,
  TableBoardCommands,
  BoardScope,
} from '@/services/table-board-commands';
import { DISCONNECTED_COMMAND, boardCommandFailureMessage } from './board-messages';
import type { ExplorerOption } from './explorer-options';
import {
  SCENE_TABS,
  gridFormOf,
  keepProportion,
  parseGridForm,
  sceneTabOfErrors,
  tabHasErrors,
  wholeOf,
  withCells,
  type GridForm,
  type GridFormErrors,
  type SceneTab,
} from './grid-form';
import { SceneGridFields } from './scene-grid-fields';
import { SceneSizeFields } from './scene-size-fields';
import { SceneVisionFields } from './scene-vision-fields';

export type ConfigureSceneDialogProps = Readonly<{
  /** The grid being configured. */
  scope: BoardScope;
  scene: SceneDto;
  commands: TableBoardCommands;
  assets: AssetsApi;
  /** Who has a memory of this grid, for "Apagar o que foi visto…". */
  explorers: readonly ExplorerOption[];
  /** `false` while reconnecting: there is no queue, so nothing is sent. */
  connected: boolean;
  onClose: () => void;
}>;

/** "Configurar cena" (master), in three tabs over one form: "Fundo e tamanho" (the image and the
 *  cells), "Grid" (distance, unit, opacity, visible, Movimento livre) and "Visão" (the vision, the
 *  memory of what was seen and its erase, which acts at once). Mounted only while open, so every
 *  opening starts from the scene as it is now, on the first tab. "Salvar cena" with a field to fix
 *  goes to the first tab that has one and focuses it. A grid past the owner's plan
 *  (`scene.planLocked`) keeps the first two tabs read-only, under the lock and its sentence.
 *
 *  Example: `{sceneDialog && <ConfigureSceneDialog scope={scope} scene={scene} commands={commands} assets={assets} explorers={explorers} connected={live} onClose={close} />}` */
export function ConfigureSceneDialog(props: ConfigureSceneDialogProps): React.JSX.Element {
  const look = useSceneLook(props.scene);
  const lock = usePlanLock('scenes', props.scene);
  const submit = useSceneSave(props, look);
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="flex h-[min(40rem,92svh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="px-6 pt-6 pb-2">
          <DialogTitle>Configurar cena</DialogTitle>
          <DialogDescription>Todos na mesa veem a mudança na hora.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit.save();
          }}
        >
          <SceneTabs {...props} look={look} lock={lock} submit={submit} />
          <SceneDialogFooter
            failure={submit.failure}
            saving={submit.saving}
            connected={props.connected}
            onCancel={props.onClose}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

type SceneLook = Readonly<{
  form: GridForm;
  vision: SceneVisionDto;
  setVision: (vision: SceneVisionDto) => void;
  background: SceneBackgroundDto | null;
  locked: boolean;
  changeForm: (form: GridForm) => void;
  chooseBackground: (asset: AssetDto | null) => void;
  setLocked: (locked: boolean) => void;
}>;

// The grid fields and the background move together: with the lock on, the cells follow the image.
function useSceneLook(scene: SceneDto): SceneLook {
  const [form, setForm] = useState(() => gridFormOf(scene));
  const [background, setBackground] = useState(scene.background);
  const [vision, setVision] = useState(scene.vision);
  const [locked, setLockedState] = useState(
    () => !scene.background || isProportional(scene, scene.background),
  );
  const chooseBackground = (asset: AssetDto | null): void => {
    if (!asset) return setBackground(null);
    const image = { assetId: asset.id, width: asset.width, height: asset.height };
    setBackground(image);
    setLockedState(true);
    setForm(withCells(form, cellsForImage(image, wholeOf(form.widthCells) ?? scene.widthCells)));
  };
  const setLocked = (next: boolean): void => {
    setLockedState(next);
    const width = wholeOf(form.widthCells);
    if (!next || !background || !width) return;
    setForm({ ...form, heightCells: String(heightForWidth(background, width)) });
  };
  const changeForm = (next: GridForm): void =>
    setForm(locked && background ? keepProportion(form, next, background) : next);
  return { form, vision, setVision, background, locked, changeForm, chooseBackground, setLocked };
}

type SceneSave = Readonly<{
  tab: SceneTab;
  pickTab: (value: string) => void;
  errors: GridFormErrors;
  failure: BoardCommandFailure | null;
  saving: boolean;
  save: () => Promise<void>;
  /** Set by a save with a field to fix; the open panel takes it once that field is on screen. */
  focusPendingRef: React.RefObject<boolean>;
}>;

// The open tab lives here because a field to fix opens its tab. Radix unmounts the closed tabs
// (what was typed lives in `useSceneLook`), so the focus is left for the panel to take.
function useSceneSave(props: ConfigureSceneDialogProps, look: SceneLook): SceneSave {
  const [tab, setTab] = useState<SceneTab>('size');
  const [errors, setErrors] = useState<GridFormErrors>({});
  const [failure, setFailure] = useState<BoardCommandFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const focusPendingRef = useRef(false);
  const showErrors = (next: GridFormErrors): void => {
    setErrors(next);
    setTab(sceneTabOfErrors(next) ?? tab);
    focusPendingRef.current = true;
  };
  const save = async (): Promise<void> => {
    const parsed = parseGridForm(look.form);
    if (!parsed.ok) return showErrors(parsed.errors);
    setErrors({});
    setSaving(true);
    const { scope, commands } = props;
    const { grid, freeMovement, rememberExplored } = parsed;
    const backgroundAssetId = look.background?.assetId ?? null;
    const result = await commands.configureScene(
      scope,
      grid,
      backgroundAssetId,
      look.vision,
      freeMovement,
      rememberExplored,
    );
    setSaving(false);
    if (result.ok) return props.onClose();
    setFailure(result.failure);
  };
  const pickTab = (value: string): void => setTab(SCENE_TABS.find((t) => t === value) ?? tab);
  return { tab, pickTab, errors, failure, saving, save, focusPendingRef };
}

type SceneTabsProps = ConfigureSceneDialogProps &
  Readonly<{ look: SceneLook; lock: PlanGate; submit: SceneSave }>;

function SceneTabs({ look, lock, submit, ...props }: SceneTabsProps): React.JSX.Element {
  const { form, changeForm } = look;
  const { errors } = submit;
  return (
    <Tabs value={submit.tab} onValueChange={submit.pickTab} className="min-h-0 flex-1">
      <TabsList className="mx-6">
        <SceneTabTrigger value="size" label="Fundo e tamanho" lock={lock} errors={errors} />
        <SceneTabTrigger value="grid" label="Grid" lock={lock} errors={errors} />
        <SceneTabTrigger value="vision" label="Visão" lock={null} errors={errors} />
      </TabsList>
      <SceneTabPanel value="size" lock={lock} submit={submit}>
        <SceneSizeFields
          {...{ form, errors, background: look.background, locked: look.locked }}
          campaignId={props.scope.campaignId}
          assets={props.assets}
          disabled={!lock.open}
          onBackground={look.chooseBackground}
          onLocked={look.setLocked}
          onChange={changeForm}
        />
      </SceneTabPanel>
      <SceneTabPanel value="grid" lock={lock} submit={submit}>
        <SceneGridFields form={form} errors={errors} disabled={!lock.open} onChange={changeForm} />
      </SceneTabPanel>
      <SceneTabPanel value="vision" lock={null} submit={submit}>
        <SceneVisionFields
          {...{ scope: props.scope, commands: props.commands, explorers: props.explorers }}
          connected={props.connected}
          vision={look.vision}
          rememberExplored={form.rememberExplored}
          onVision={look.setVision}
          onRememberExplored={(rememberExplored) => changeForm({ ...form, rememberExplored })}
        />
      </SceneTabPanel>
    </Tabs>
  );
}

type SceneTabTriggerProps = Readonly<{
  value: SceneTab;
  label: string;
  /** `null` on the tab the plan never locks. */
  lock: PlanGate | null;
  errors: GridFormErrors;
}>;

function SceneTabTrigger({ value, label, lock, errors }: SceneTabTriggerProps): React.JSX.Element {
  return (
    <TabsTrigger value={value}>
      {lock && <PlanLockSeal gate={lock} className="[&_svg]:size-3.5" />}
      {label}
      {tabHasErrors(errors, value) && (
        <CircleAlertIcon
          role="img"
          aria-label="Tem campo para corrigir"
          aria-hidden={false}
          className="size-3.5 text-destructive-text"
        />
      )}
    </TabsTrigger>
  );
}

type SceneTabPanelProps = Readonly<{
  value: SceneTab;
  lock: PlanGate | null;
  submit: SceneSave;
  children: React.ReactNode;
}>;

// Each tab scrolls inside itself, so the header and the footer stay put.
function SceneTabPanel({ value, ...fields }: SceneTabPanelProps): React.JSX.Element {
  return (
    <TabsContent value={value} className="flex flex-col gap-5 overflow-y-auto px-6 py-4">
      <SceneTabFields value={value} {...fields} />
    </TabsContent>
  );
}

// Inside the content, so it mounts only with the open tab. Past the plan, the lock's sentence on
// top and the fields off below it.
function SceneTabFields({ value, lock, submit, children }: SceneTabPanelProps): React.JSX.Element {
  const hintId = useId();
  const fieldsRef = useFirstErrorFocus(submit, value);
  const locked = lock !== null && !lock.open;
  return (
    <>
      {locked && (
        <div className="flex items-start gap-2">
          <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <p id={hintId} className="text-xs text-muted-foreground">
            {lock.hint}
          </p>
        </div>
      )}
      <fieldset
        ref={fieldsRef}
        disabled={locked}
        aria-describedby={locked ? hintId : undefined}
        className="min-w-0"
      >
        {children}
      </fieldset>
    </>
  );
}

// Runs when the fields mount (the save opened their tab) and when new errors come (it was open).
// The closing tab's fields are still mounted for a render: only the tab being opened takes it.
function useFirstErrorFocus(
  submit: SceneSave,
  value: SceneTab,
): React.RefObject<HTMLFieldSetElement | null> {
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const { focusPendingRef, errors, tab } = submit;
  useEffect(() => {
    if (!focusPendingRef.current || tab !== value) return;
    const field = fieldsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!field) return;
    focusPendingRef.current = false;
    field.focus();
  }, [focusPendingRef, errors, tab, value]);
  return fieldsRef;
}

type SceneDialogFooterProps = Readonly<{
  failure: BoardCommandFailure | null;
  saving: boolean;
  connected: boolean;
  onCancel: () => void;
}>;

// Fixed under every tab, so a refusal or the lost connection reads wherever the master is.
function SceneDialogFooter(props: SceneDialogFooterProps): React.JSX.Element {
  const { failure, saving, connected } = props;
  return (
    <footer className="flex items-center gap-3 border-t border-border px-6 py-4">
      <div className="min-w-0 flex-1 text-sm">
        {!connected && (
          <p role="status" className="text-muted-foreground">
            {DISCONNECTED_COMMAND}
          </p>
        )}
        {connected && failure && (
          <p role="alert" className="text-destructive-text">
            {boardCommandFailureMessage(failure)}
          </p>
        )}
      </div>
      <Button type="button" variant="outline" onClick={props.onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={saving || !connected} aria-busy={saving}>
        {saving ? 'Salvando…' : 'Salvar cena'}
      </Button>
    </footer>
  );
}
