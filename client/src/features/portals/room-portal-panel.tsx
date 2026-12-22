import type { PlanLimits, PortalDto, SceneDto } from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import { useBoardInteraction, type BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import type { PortalImageTarget } from './portal-end-fields';
import { NextPortalFields, PortalFields, PortalPanel } from './portal-panel';
import {
  portalCeilingOf,
  portalCreateGate,
  portalEditGate,
  type PortalGrid,
} from './portal-plan-gate';
import { usePortalPairActions } from './use-portal-pair-actions';

const FIRST_STEPS =
  'Clique no mapa para pôr o portal A e de novo para pôr o B. Quem para em um pode ir para o outro.';
const ANOTHER_PAIR = 'Clique no mapa para pôr outro par, ou escolha um par para editar.';
const PUT_THE_B = 'Agora clique onde fica o portal B.';
const PICK_TO_EDIT = 'Escolha um par no mapa para editar.';
const PICK_TO_REMOVE = 'Escolha um par no mapa para esconder ou excluir.';

type PortalStores = Readonly<{
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
}>;

export type RoomPortalPanelProps = PortalStores & PortalImageTarget;

const NO_PORTALS: readonly PortalDto[] = [];

/** The portals panel of the room: the pair picked, while it is on the board, or the next one. Past
 *  the table's plan a pair is read only, but hides and is deleted.
 *
 *  Example: `<RoomPortalPanel board={table.board} interaction={interaction} campaignId={campaign.id} assets={assets} />` */
export function RoomPortalPanel(props: RoomPortalPanelProps): React.JSX.Element | null {
  const { board, interaction, campaignId, assets } = props;
  const { table: limits } = usePlanLimits();
  const scene = useBoard(board, (state) => state.board?.scene ?? null);
  const portals = useBoard(board, (state) => state.board?.portals ?? NO_PORTALS);
  const pickedId = useBoardInteraction(interaction, (state) => state.selectedPortalId);
  if (!scene) return null;
  const shown = { board, interaction, limits, grid: { scene, portals } };
  const picked = portals.find(({ id }) => id === pickedId);
  return (
    <PortalPanel>
      {picked ? (
        <PickedPortal key={picked.id} {...shown} portal={picked} images={{ campaignId, assets }} />
      ) : (
        <NextPortal {...shown} />
      )}
    </PortalPanel>
  );
}

type ShownGrid = PortalStores &
  Readonly<{
    limits: PlanLimits | null;
    grid: Readonly<{ scene: SceneDto; portals: readonly PortalDto[] }>;
  }>;

type PickedPortalProps = ShownGrid & Readonly<{ portal: PortalDto; images: PortalImageTarget }>;

function PickedPortal(props: PickedPortalProps): React.JSX.Element {
  const { board, interaction, limits, grid, portal, images } = props;
  const disconnected = useBoardInteraction(interaction, (state) => state.readOnly);
  const actions = usePortalPairActions({ board, interaction }, portal.id);
  return (
    <PortalFields
      portal={portal}
      scene={grid.scene}
      images={images}
      lock={portalEditGate(limits, grid, portal.id)}
      disconnected={disconnected}
      actions={actions}
    />
  );
}

function NextPortal({ interaction, limits, grid }: ShownGrid): React.JSX.Element {
  const disconnected = useBoardInteraction(interaction, (state) => state.readOnly);
  const putting = useBoardInteraction(interaction, (state) => state.portalDraft !== null);
  const color = useBoardInteraction(
    interaction,
    (state) => state.portalDraft?.color ?? state.portalColor,
  );
  return (
    <NextPortalFields
      {...nextStepOf(limits, grid, putting)}
      color={color}
      disabled={disconnected}
      onColor={interaction.getState().setPortalColor}
    />
  );
}

type NextStep = Readonly<{ text: string; reason: string | null; usage: string | null }>;

// `reason` only where no pair fits however many are deleted: no portals in the plan, or a grid past
// it. At the ceiling, the count says it all.
function nextStepOf(limits: PlanLimits | null, grid: PortalGrid, putting: boolean): NextStep {
  const ceiling = portalCeilingOf(limits);
  const gate = portalCreateGate(limits, grid);
  if (!gate.open && (ceiling === 0 || grid.scene.planLocked)) {
    return { text: PICK_TO_REMOVE, reason: gate.hint, usage: null };
  }
  const stored = grid.portals.length;
  const usage = `${String(stored)} de ${String(ceiling)} pares neste grid`;
  if (putting) return { text: PUT_THE_B, reason: null, usage };
  if (!gate.open) return { text: PICK_TO_EDIT, reason: null, usage };
  return { text: stored === 0 ? FIRST_STEPS : ANOTHER_PAIR, reason: null, usage };
}
