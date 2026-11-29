import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { RoomTokenFramingDialog } from '@/features/tokens/room-token-dialog';
import { framingOfCropArea } from '@/lib/token-framing';
import { assetUrlOf } from '@/services/assets-api';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { createTablePresenceStore, type TablePresenceStore } from '@/stores/table-presence-store';
import { LYRA_PORTRAIT } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { PORTRAIT_IMAGE } from '../../support/crop-area-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { LYRA_ID, lyra, vharnBoard, VHARN_GRID } from '../../support/table-session-fixtures';

const FACE_AREA = { x: 20, y: 5, width: 60, height: 43 };
const FACE = { x: 0.5, y: 0.3, zoom: 1.6 };

// jsdom decodes no image: the lazy react-easy-crop area is the spec's fake.
vi.mock('@/components/image-crop/crop-area', async () => {
  const { fakeCropAreaReporting } = await import('../../support/crop-area-fake');
  return { default: fakeCropAreaReporting({ x: 20, y: 5, width: 60, height: 43 }) };
});

describe('RoomTokenFramingDialog', () => {
  let board: StoreApi<BoardStore>;
  let presence: StoreApi<TablePresenceStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;
  let closed: number;

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    presence = createTablePresenceStore(VHARN.id);
    presence.getState().apply({ kind: 'status', status: 'live' });
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: (failure) => `recusado: ${failure}`,
    });
    closed = 0;
  });

  function openOn(token: ReturnType<typeof lyra>): void {
    board.getState().apply({ kind: 'board', state: vharnBoard({ tokens: [token] }) });
    render(
      <RoomTokenFramingDialog
        board={board}
        presence={presence}
        interaction={interaction}
        tokenId={token.id}
        onClose={() => (closed += 1)}
      />,
    );
  }

  async function frameTheFace(): Promise<void> {
    await userEvent.click(await screen.findByRole('button', { name: 'Imagem de teste carregada' }));
    await userEvent.click(screen.getByRole('button', { name: 'Recorte de teste' }));
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar borda redonda' }));
  }

  function restyled(): unknown[] {
    return commands.sentAs('restyleTokens').map(({ fields }) => fields);
  }

  it('opens on the image of the token and its framing', async () => {
    openOn(lyra({ imageAssetId: LYRA_PORTRAIT.id, frame: 'round', framing: FACE }));

    const area = await screen.findByLabelText('Área de recorte');

    expect(area).toHaveAttribute('data-image', assetUrlOf(LYRA_PORTRAIT.id));
    expect(area).toHaveAttribute('data-zoom', String(FACE.zoom));
  });

  it('"Aplicar" sends the round frame and the framing in one restyle, and closes', async () => {
    openOn(lyra({ imageAssetId: LYRA_PORTRAIT.id }));

    await frameTheFace();

    const framing = framingOfCropArea(FACE_AREA, PORTRAIT_IMAGE);
    expect(restyled()).toEqual([{ tokenIds: [LYRA_ID], style: { frame: 'round', framing } }]);
    expect(closed).toBe(1);
  });

  it('"Cancelar" sends nothing', async () => {
    openOn(lyra({ imageAssetId: LYRA_PORTRAIT.id }));

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(restyled()).toEqual([]);
    expect(closed).toBe(1);
  });

  it('a refused restyle says why on the status line', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    openOn(lyra({ imageAssetId: LYRA_PORTRAIT.id }));

    await frameTheFace();
    await act(() => Promise.resolve());

    expect(interaction.getState().notice).toBe('recusado: forbidden');
  });

  it('without the table connection, "Aplicar" waits', async () => {
    presence.getState().apply({ kind: 'status', status: 'reconnecting' });
    openOn(lyra({ imageAssetId: LYRA_PORTRAIT.id }));

    await userEvent.click(await screen.findByRole('button', { name: 'Imagem de teste carregada' }));

    expect(screen.getByRole('button', { name: 'Aplicar borda redonda' })).toBeDisabled();
  });

  it('a token without an image (or gone) shows no dialog', () => {
    openOn(lyra());

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
