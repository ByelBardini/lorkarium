import {
  PLAN_LIMITS,
  type BoardStateDto,
  type PlanLimits,
  type PortalContentDto,
} from '@lorkarium/contracts';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { boardCommandFailureMessage } from '@/features/board/board-messages';
import { RoomPortalPanel } from '@/features/portals/room-portal-panel';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { AssetsApiFake, LYRA_PORTRAIT } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
  towerStairsContent,
} from '../../support/portal-fixtures';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import { onTablePlan } from '../../support/table-plan';
import { VHARN_GRID, VHARN_SCENE, vharnBoard } from '../../support/table-session-fixtures';

const RUNE_ID = '7d6e5f4a-3b2c-4d1e-8f9a-0b1c2d3e4f5a';
const FIRST_STEPS =
  'Clique no mapa para pôr o portal A e de novo para pôr o B. Quem para em um pode ir para o outro.';
const NOT_PAIR_IN_PLAN =
  'Portais não fazem parte do plano Grátis. O Narrador libera 5 pares por grid.';
const PAIR_READ_ONLY =
  'Este portal passou do limite do plano Grátis (0) e está só leitura: atravessar, esconder, ' +
  'mostrar e excluir seguem livres. Exclua um portal mais antigo ou suba de plano.';

describe('RoomPortalPanel', () => {
  let commands: TableBoardCommandsFake;
  let assets: AssetsApiFake;
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;

  beforeEach(() => {
    commands = new TableBoardCommandsFake();
    assets = new AssetsApiFake();
    board = createBoardStore(VHARN.id, () => undefined);
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: boardCommandFailureMessage,
    });
    interaction.getState().allowLayerChoice(true);
    interaction.getState().setTool('portals');
  });

  function confirm(state: Partial<BoardStateDto>): void {
    act(() => board.getState().apply({ kind: 'board', state: vharnBoard(state) }));
  }

  function pick(portalId: string): void {
    act(() => interaction.getState().pointer({ kind: 'portalPicked', portalId }));
  }

  function open(state: Partial<BoardStateDto>, limits: PlanLimits = PLAN_LIMITS.narrador): void {
    confirm(state);
    render(
      onTablePlan(
        limits,
        <RoomPortalPanel
          board={board}
          interaction={interaction}
          campaignId={VHARN.id}
          assets={assets}
        />,
      ),
    );
  }

  function openPicked(state: Partial<BoardStateDto> = {}, limits?: PlanLimits): void {
    open({ portals: [towerStairs()], ...state }, limits);
    pick(TOWER_STAIRS_ID);
  }

  const panel = () => within(screen.getByRole('region', { name: 'Portais' }));
  const end = (letter: 'A' | 'B') =>
    within(panel().getByRole('group', { name: `Portal ${letter}` }));
  const width = (letter: 'A' | 'B') => end(letter).getByLabelText('Largura (casas)');
  const height = (letter: 'A' | 'B') => end(letter).getByLabelText('Altura (casas)');
  const nameField = () => panel().getByLabelText('Nome (opcional)');
  const edits = () =>
    commands
      .sentAs('updatePortal')
      .map(({ fields }) => (fields as Readonly<{ portal: PortalContentDto }>).portal);

  async function retype(field: HTMLElement, text: string): Promise<void> {
    await userEvent.clear(field);
    if (text !== '') await userEvent.type(field, text);
    await userEvent.tab();
  }

  describe('with no pair picked', () => {
    it('a grid without portals teaches the two clicks and counts "0 de 5 pares neste grid"', () => {
      open({ portals: [] });

      expect(panel().getByText(FIRST_STEPS)).toBeInTheDocument();
      expect(panel().getByText('0 de 5 pares neste grid')).toBeInTheDocument();
    });

    it('with the A put, asks for the B', () => {
      open({ portals: [] });

      act(() => void interaction.getState().putPortalEnd({ col: 3, row: 2 }, VHARN_SCENE));

      expect(panel().getByText('Agora clique onde fica o portal B.')).toBeInTheDocument();
      expect(panel().queryByText(FIRST_STEPS)).not.toBeInTheDocument();
    });

    it('the color picked is the one the next pair is sent in', async () => {
      open({ portals: [] });

      await userEvent.click(panel().getByRole('radio', { name: 'Musgo' }));
      await act(() => interaction.getState().putPortalEnd({ col: 3, row: 2 }, VHARN_SCENE));
      await act(() => interaction.getState().putPortalEnd({ col: 8, row: 6 }, VHARN_SCENE));

      expect(commands.sentAs('createPortal')[0]?.fields).toMatchObject({
        portal: { color: 'moss' },
      });
    });

    it('a color picked with the A already put paints this very pair', async () => {
      open({ portals: [] });
      await act(() => interaction.getState().putPortalEnd({ col: 3, row: 2 }, VHARN_SCENE));

      await userEvent.click(panel().getByRole('radio', { name: 'Ouro' }));

      expect(interaction.getState().portalDraft?.color).toBe('gold');
    });

    it('at 5 of 5 pairs it points at the pairs there are, not at another click', () => {
      open({ portals: fivePairs() });

      expect(panel().getByText('Escolha um par no mapa para editar.')).toBeInTheDocument();
      expect(panel().getByText('5 de 5 pares neste grid')).toBeInTheDocument();
    });
  });

  describe('with a pair picked', () => {
    it('shows its name, color, sizes, images and visibility', () => {
      const pair = towerStairs();
      openPicked({
        portals: [{ ...pair, a: { ...pair.a, imageAssetId: RUNE_ID }, hidden: true }],
      });

      expect(nameField()).toHaveValue('Escada da torre');
      expect(panel().getByRole('radio', { name: 'Violeta' })).toBeChecked();
      expect([width('A'), height('A'), width('B'), height('B')].map(valueOf)).toEqual([
        '2',
        '1',
        '1',
        '1',
      ]);
      expect(end('A').getByRole('button', { name: 'Trocar imagem' })).toBeInTheDocument();
      expect(end('B').getByRole('button', { name: 'Escolher imagem' })).toBeInTheDocument();
      expect(panel().getByRole('switch', { name: 'Escondido dos jogadores' })).toBeChecked();
      expect(panel().getByRole('button', { name: 'Excluir par' })).toBeEnabled();
    });

    it('a color tile sends the pair in that color', async () => {
      openPicked();

      await userEvent.click(panel().getByRole('radio', { name: 'Musgo' }));

      expect(edits()).toEqual([towerStairsContent({ color: 'moss' })]);
    });

    it('hiding sends setPortalHidden, free of the undo of the content', async () => {
      openPicked();

      await userEvent.click(panel().getByRole('switch', { name: 'Escondido dos jogadores' }));

      expect(commands.sent.map(({ name, fields }) => [name, fields])).toEqual([
        ['setPortalHidden', { portalId: TOWER_STAIRS_ID, hidden: true }],
      ]);
    });

    it('"Excluir par" deletes it and the panel goes back to the next pair', async () => {
      openPicked();

      await userEvent.click(panel().getByRole('button', { name: 'Excluir par' }));

      expect(commands.sentAs('deletePortal')[0]?.fields).toMatchObject({
        portalId: TOWER_STAIRS_ID,
      });
      expect(panel().queryByLabelText('Nome (opcional)')).not.toBeInTheDocument();
    });

    it('another master deletes the pair open: the panel goes back to empty', () => {
      openPicked();

      confirm({ portals: [] });

      expect(panel().getByText(FIRST_STEPS)).toBeInTheDocument();
    });

    it('picking another pair shows its own values, not what was typed on the first', async () => {
      openPicked({ portals: [towerStairs(), cellarHatch()] });
      await userEvent.type(nameField(), ' velha');

      pick(CELLAR_HATCH_ID);

      expect(nameField()).toHaveValue('');
    });
  });

  describe('the size of an end', () => {
    it('B to 1×3 sends one command per field, and leaves the A alone', async () => {
      openPicked();

      await retype(height('B'), '3');

      const { b } = towerStairsContent();
      expect(edits()).toEqual([towerStairsContent({ b: { ...b, height: 3 } })]);
    });

    it('A from 1×1 to 2×1 sends width 2 and height 1, once', async () => {
      const { a } = towerStairs();
      openPicked({ portals: [towerStairs({ a: { ...a, width: 1 } })] });

      await retype(width('A'), '2');

      expect(edits()).toEqual([towerStairsContent()]);
    });

    it.each(['0', '11', '1,5', ''])(
      '"%s" is refused on the field and sends nothing',
      async (text) => {
        openPicked();

        await retype(width('A'), text);

        expect(width('A')).toHaveAccessibleDescription('Use casas inteiras, de 1 a 10.');
        expect(width('A')).toBeInvalid();
        expect(edits()).toEqual([]);
      },
    );

    it('a size past the edge of the grid says so and sends nothing', async () => {
      const { b } = towerStairs();
      const col = VHARN_SCENE.widthCells - 1;
      openPicked({ portals: [towerStairs({ b: { ...b, col } })] });

      await retype(width('B'), '2');

      expect(width('B')).toHaveAccessibleDescription('Com esse tamanho, o portal sai do grid.');
      expect(edits()).toEqual([]);
    });

    it('a size over the other end says which one it covers and sends nothing', async () => {
      openPicked({ portals: [towerStairs({ b: { ...towerStairs().b, col: 8, row: 4 } })] });

      await retype(width('A'), '4');

      expect(width('A')).toHaveAccessibleDescription('Com esse tamanho, ele cobre o portal B.');
      expect(edits()).toEqual([]);
    });

    it('the size it already has sends nothing', async () => {
      openPicked();

      await retype(width('A'), '2');

      expect(edits()).toEqual([]);
    });

    it('the same size written another way ("02") sends nothing and goes back to "2"', async () => {
      openPicked();

      await retype(width('A'), '02');

      expect(edits()).toEqual([]);
      expect(width('A')).toHaveValue('2');
    });

    it('the height left before the width is answered goes on top of the new width', async () => {
      openPicked();
      const { a } = towerStairs();
      commands.hold();

      await retype(width('A'), '3');
      await userEvent.clear(height('A'));
      await userEvent.type(height('A'), '2');
      await userEvent.tab();
      confirm({ portals: [towerStairs({ a: { ...a, width: 3 } })] });
      await act(async () => commands.release());

      await waitFor(() =>
        expect(edits()).toEqual([
          towerStairsContent({ a: { ...a, width: 3 } }),
          towerStairsContent({ a: { ...a, width: 3, height: 2 } }),
        ]),
      );
    });

    it('undone after being confirmed, the field shows the confirmed size again', async () => {
      openPicked();
      const { a } = towerStairs();
      await retype(width('A'), '3');
      confirm({ portals: [towerStairs({ a: { ...a, width: 3 } })] });

      confirm({ portals: [towerStairs()] });

      expect(width('A')).toHaveValue('2');
    });
  });

  describe('the name', () => {
    it('is sent, trimmed, on leaving the field', async () => {
      openPicked();

      await retype(nameField(), ' Alçapão ');

      expect(edits()).toEqual([towerStairsContent({ name: 'Alçapão' })]);
    });

    it('is sent once on Enter, and not again on leaving', async () => {
      openPicked();

      await userEvent.clear(nameField());
      await userEvent.type(nameField(), 'Alçapão{Enter}');
      await userEvent.tab();

      expect(edits()).toEqual([towerStairsContent({ name: 'Alçapão' })]);
    });

    it('emptied, leaves the pair unnamed', async () => {
      openPicked();

      await retype(nameField(), '  ');

      expect(edits()).toEqual([towerStairsContent({ name: null })]);
    });

    it('the same as before sends nothing', async () => {
      openPicked();

      await retype(nameField(), 'Escada da torre ');

      expect(edits()).toEqual([]);
      expect(nameField()).toHaveValue('Escada da torre');
    });

    it('stops at 40 characters, counted under the field', async () => {
      openPicked();

      await userEvent.clear(nameField());
      await userEvent.type(nameField(), 'x'.repeat(41));

      expect(nameField()).toHaveValue('x'.repeat(40));
      expect(panel().getByText('40/40')).toBeInTheDocument();
    });
  });

  describe('the image of an end', () => {
    it('a file sent as a portal image goes on that end alone', async () => {
      openPicked();

      await userEvent.upload(end('B').getByLabelText('Arquivo de imagem'), pngFile());

      const { b } = towerStairsContent();
      await waitFor(() =>
        expect(edits()).toEqual([
          towerStairsContent({ b: { ...b, imageAssetId: LYRA_PORTRAIT.id } }),
        ]),
      );
      expect(assets.sent).toMatchObject([{ kind: 'upload', purpose: 'portal' }]);
    });

    it('is taken away from its own end', async () => {
      const { a } = towerStairs();
      openPicked({ portals: [towerStairs({ a: { ...a, imageAssetId: RUNE_ID } })] });

      await userEvent.click(panel().getByRole('button', { name: 'Remover imagem do portal A' }));

      expect(edits()).toEqual([towerStairsContent()]);
    });

    it('a file that is not an image says why on that end and changes nothing', async () => {
      openPicked();
      assets.answerWith({ ok: false, failure: { kind: 'link_blocked' } });

      await userEvent.click(end('A').getByRole('button', { name: 'Usar link de imagem' }));
      await userEvent.type(
        end('A').getByLabelText('Link da imagem'),
        'https://exemplo.com/a.png{Enter}',
      );

      expect(await end('A').findByRole('alert')).not.toBeEmptyDOMElement();
      expect(end('B').queryByRole('alert')).not.toBeInTheDocument();
      expect(edits()).toEqual([]);
    });
  });

  describe('refused by the server', () => {
    const GONE = 'Esse portal não está mais na mesa.';
    beforeEach(() => commands.answerWith({ ok: false, failure: 'portal_not_found' }));

    it('a name goes back to the confirmed one and the reason shows under it', async () => {
      openPicked();

      await retype(nameField(), 'Alçapão');

      await waitFor(() => expect(nameField()).toHaveValue('Escada da torre'));
      expect(nameField()).toHaveAccessibleDescription(GONE);
    });

    it('a size goes back to the confirmed one and the reason shows on that end', async () => {
      openPicked();

      await retype(width('A'), '3');

      await waitFor(() => expect(width('A')).toHaveValue('2'));
      expect(width('A')).toHaveAccessibleDescription(GONE);
    });

    it('an image says why on its own end', async () => {
      openPicked();

      await userEvent.upload(end('B').getByLabelText('Arquivo de imagem'), pngFile());

      expect(await end('B').findByRole('alert')).toHaveTextContent(GONE);
      expect(end('A').queryByRole('alert')).not.toBeInTheDocument();
    });

    it.each([
      ['a color', () => panel().getByRole('radio', { name: 'Musgo' })],
      ['hiding', () => panel().getByRole('switch', { name: 'Escondido dos jogadores' })],
      ['deleting', () => panel().getByRole('button', { name: 'Excluir par' })],
    ])('%s refused says why in the panel and keeps the pair open', async (_what, control) => {
      openPicked();

      await userEvent.click(control());

      expect(await panel().findByRole('alert')).toHaveTextContent(GONE);
      expect(nameField()).toHaveValue('Escada da torre');
    });
  });

  describe('past the plan', () => {
    it('on Grátis with pairs kept, no pair picked: says why and offers no next pair', () => {
      open({ portals: [towerStairs()] }, PLAN_LIMITS.free);

      expect(panel().getByText(NOT_PAIR_IN_PLAN)).toBeInTheDocument();
      expect(
        panel().getByText('Escolha um par no mapa para esconder ou excluir.'),
      ).toBeInTheDocument();
      expect(panel().queryByRole('radio')).not.toBeInTheDocument();
    });

    it('a pair past the ceiling is read only, but hides and is deleted', () => {
      openPicked({}, PLAN_LIMITS.free);

      expect(panel().getByText(PAIR_READ_ONLY)).toBeInTheDocument();
      expect(nameField()).toBeDisabled();
      expect(width('A')).toBeDisabled();
      expect(panel().getByRole('radio', { name: 'Musgo' })).toBeDisabled();
      expect(end('B').getByRole('button', { name: 'Escolher imagem' })).toBeDisabled();
      expect(panel().getByRole('switch', { name: 'Escondido dos jogadores' })).toBeEnabled();
      expect(panel().getByRole('button', { name: 'Excluir par' })).toBeEnabled();
    });

    it('of 6 pairs on Narrador the 5th is still edited and the 6th is read only', () => {
      open({ portals: [...fivePairs(), towerStairs()] });

      pick(pairId(5));
      expect(nameField()).toBeEnabled();
      pick(TOWER_STAIRS_ID);

      expect(nameField()).toBeDisabled();
    });

    it('a grid past the plan keeps its pairs read only', () => {
      openPicked({ scene: { ...VHARN_SCENE, planLocked: true } }, PLAN_LIMITS.narrador);

      expect(nameField()).toBeDisabled();
      expect(
        panel().getByText(/^Este grid passou do limite do plano Narrador/),
      ).toBeInTheDocument();
    });
  });

  // The bar covered "Excluir par" on a 600 px window, even scrolled to the end.
  it('scrolls inside and stops above the chat bar at the foot of the board', () => {
    openPicked();

    expect(screen.getByRole('region', { name: 'Portais' })).toHaveClass(
      'top-16',
      'max-h-[calc(100%-8rem)]',
      'overflow-y-auto',
    );
  });

  it('disconnected, every field is off and its value stays in sight', () => {
    openPicked();

    act(() => interaction.getState().setReadOnly(true));

    expect(nameField()).toHaveValue('Escada da torre');
    for (const control of [
      nameField(),
      width('A'),
      panel().getByRole('radio', { name: 'Violeta' }),
      end('A').getByRole('button', { name: 'Escolher imagem' }),
      panel().getByRole('switch', { name: 'Escondido dos jogadores' }),
      panel().getByRole('button', { name: 'Excluir par' }),
    ]) {
      expect(control).toBeDisabled();
    }
  });
});

function valueOf(field: HTMLElement): string {
  return (field as HTMLInputElement).value;
}

function pngFile(): File {
  return new File(['x'], 'espiral.png', { type: 'image/png' });
}

function pairId(place: number): string {
  return `c9d0e1f2-a3b4-4c5d-8e6f-7a8b9c0d1e0${place}`;
}

function fivePairs() {
  return [1, 2, 3, 4, 5].map((place) => cellarHatch({ id: pairId(place) }));
}
