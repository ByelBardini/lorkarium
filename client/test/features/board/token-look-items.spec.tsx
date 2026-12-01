import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { TokenContextMenu } from '@/features/board/token-context-menu';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { fireAura, goldAura } from '../../support/aura-fixtures';
import { VHARN } from '../../support/campaigns-api-fake';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  KAEL_ID,
  LYRA_ID,
  kael,
  lyra,
  vharnBoard,
  VHARN_GRID,
} from '../../support/table-session-fixtures';
import { shapeshiftingLyra } from '../../support/token-form-fixtures';

const GOBLIN_ID = '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f';
const PORTRAIT_ID = '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c1d';

describe('TokenLookItems ("Aparência ▸" in the token menu)', () => {
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;
  let closed: number;
  let imageOf: string[];
  let auraOf: string[];
  let framingOf: string[];

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    withTokens(lyra(), kael());
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: (failure) => `recusado: ${failure}`,
    });
    interaction.getState().allowLayerChoice(true);
    closed = 0;
    imageOf = [];
    auraOf = [];
    framingOf = [];
  });

  function withTokens(...tokens: ReturnType<typeof lyra>[]): void {
    board.getState().apply({ kind: 'board', state: vharnBoard({ tokens }) });
  }

  function withPortrait(overrides: Parameters<typeof lyra>[0] = {}): void {
    withTokens(lyra({ imageAssetId: PORTRAIT_ID, ...overrides }), kael());
  }

  async function openLookOn(tokenId: string): Promise<void> {
    render(
      <TokenContextMenu
        request={{ tokenId, x: 120, y: 80 }}
        board={board}
        interaction={interaction}
        onApplyCondition={() => undefined}
        onChangeImage={(id) => imageOf.push(id)}
        onChangeAura={(id) => auraOf.push(id)}
        onFrameRound={(id) => framingOf.push(id)}
        onEditForms={() => undefined}
        onClose={() => (closed += 1)}
      />,
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Aparência' }));
  }

  function restyled(): unknown[] {
    return commands.sentAs('restyleTokens').map(({ fields }) => fields);
  }

  it('the look items wait inside "Aparência", not on the top level', async () => {
    withPortrait();
    render(
      <TokenContextMenu
        request={{ tokenId: LYRA_ID, x: 120, y: 80 }}
        board={board}
        interaction={interaction}
        onApplyCondition={() => undefined}
        onChangeImage={() => undefined}
        onChangeAura={() => undefined}
        onFrameRound={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(screen.queryByRole('menuitem', { name: 'Imagem…' })).toBeNull();
    expect(screen.queryByRole('menuitemcheckbox', { name: 'Borda redonda' })).toBeNull();

    await userEvent.click(screen.getByRole('menuitem', { name: 'Aparência' }));

    expect(screen.getByRole('menuitem', { name: 'Imagem…' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' })).toBeInTheDocument();
  });

  it('a player sees the image items with the state of the token', async () => {
    interaction.getState().allowLayerChoice(false);
    withPortrait({ flipX: true });
    await openLookOn(LYRA_ID);

    expect(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(
      screen.getByRole('menuitemcheckbox', { name: 'Inverter na horizontal' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Inverter na vertical' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('"Imagem…" asks for the image dialog of that token', async () => {
    await openLookOn(KAEL_ID);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Imagem…' }));

    expect(imageOf).toEqual([KAEL_ID]);
    expect(closed).toBe(1);
  });

  it('"Aura…" asks for the aura dialog of that token', async () => {
    withTokens(lyra({ canControl: true }), kael());
    await openLookOn(LYRA_ID);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Aura…' }));

    expect(auraOf).toEqual([LYRA_ID]);
  });

  it('Caio on the Lyra of Bia, which he does not control, has no "Aura…"', async () => {
    interaction.getState().allowLayerChoice(false);
    withTokens(lyra({ canControl: false }));
    await openLookOn(LYRA_ID);

    expect(screen.queryByRole('menuitem', { name: 'Aura…' })).toBeNull();
  });

  it('the master has "Aura…" on a goblin of the objects layer', async () => {
    withTokens(lyra({ id: GOBLIN_ID, name: 'Goblin', layer: 'objects' }));
    await openLookOn(GOBLIN_ID);

    expect(screen.getByRole('menuitem', { name: 'Aura…' })).toBeInTheDocument();
  });

  it('with Lyra and Kael selected there is no "Imagem…", "Aura…" nor "Forma"', async () => {
    withTokens(shapeshiftingLyra({ canControl: true }), kael());
    interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
    await openLookOn(LYRA_ID);

    expect(screen.queryByRole('menuitem', { name: 'Imagem…' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Aura…' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Forma' })).toBeNull();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' })).toBeInTheDocument();
  });

  describe('"Tirar aura", at once', () => {
    it('Bia on her Lyra with a fire aura takes it away with no dialog', async () => {
      withTokens(lyra({ canControl: true, aura: fireAura() }));
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitem', { name: 'Tirar aura' }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID], style: { aura: null } }]);
      expect(auraOf).toEqual([]);
    });

    it('with Lyra and Kael selected, both with an aura, it takes both away in one restyle', async () => {
      withTokens(lyra({ aura: fireAura() }), kael({ aura: goldAura() }));
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitem', { name: 'Tirar aura' }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID, KAEL_ID], style: { aura: null } }]);
    });

    it('a selected token without an aura, or not controlled, is left out', async () => {
      const goblin = lyra({ id: GOBLIN_ID, name: 'Goblin', aura: goldAura(), canControl: false });
      withTokens(lyra({ aura: fireAura() }), kael(), goblin);
      interaction.getState().selectMany([LYRA_ID, KAEL_ID, GOBLIN_ID], { additive: false });
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitem', { name: 'Tirar aura' }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID], style: { aura: null } }]);
    });

    it('a token without an aura has no "Tirar aura"', async () => {
      withTokens(lyra({ aura: null }));
      await openLookOn(LYRA_ID);

      expect(screen.queryByRole('menuitem', { name: 'Tirar aura' })).toBeNull();
    });

    it('Caio on the Lyra of Bia, which he does not control, has no "Tirar aura"', async () => {
      withTokens(lyra({ canControl: false, aura: fireAura() }));
      await openLookOn(LYRA_ID);

      expect(screen.queryByRole('menuitem', { name: 'Tirar aura' })).toBeNull();
    });
  });

  describe('the frame and the flips', () => {
    it('"Borda redonda" on a square token with an image asks for its framing, and sends nothing', async () => {
      withPortrait();
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' }));

      expect(framingOf).toEqual([LYRA_ID]);
      expect(restyled()).toEqual([]);
      expect(closed).toBe(1);
    });

    it('"Borda redonda" on a round token unchecks it straight to square, with no framing', async () => {
      withPortrait({ frame: 'round' });
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID], style: { frame: 'square' } }]);
      expect(framingOf).toEqual([]);
    });

    it('a round token with an image has "Ajustar enquadramento…" right under the frame, asking for its framing', async () => {
      withPortrait({ frame: 'round' });
      await openLookOn(LYRA_ID);

      const look = screen.getAllByRole('menu').at(-1);
      const names = [...(look?.querySelectorAll('[role^="menuitem"]') ?? [])].map(
        (item) => item.textContent ?? '',
      );
      const round = names.indexOf('Borda redonda');
      expect(names[round + 1]).toBe('Ajustar enquadramento…');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Ajustar enquadramento…' }));

      expect(framingOf).toEqual([LYRA_ID]);
      expect(restyled()).toEqual([]);
    });

    it('a square token with an image has no "Ajustar enquadramento…"', async () => {
      withPortrait();
      await openLookOn(LYRA_ID);

      expect(screen.queryByRole('menuitem', { name: 'Ajustar enquadramento…' })).toBeNull();
    });

    it('a round token without an image has no "Ajustar enquadramento…"', async () => {
      withTokens(lyra({ frame: 'round' }), kael());
      await openLookOn(LYRA_ID);

      expect(screen.queryByRole('menuitem', { name: 'Ajustar enquadramento…' })).toBeNull();
    });

    it('with Lyra and Kael selected, "Borda redonda" rounds both straight away, centered', async () => {
      withPortrait();
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Borda redonda' }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID, KAEL_ID], style: { frame: 'round' } }]);
      expect(framingOf).toEqual([]);
    });

    it('with Lyra and Kael selected, a round Lyra has no "Ajustar enquadramento…"', async () => {
      withPortrait({ frame: 'round' });
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      await openLookOn(LYRA_ID);

      expect(screen.queryByRole('menuitem', { name: 'Ajustar enquadramento…' })).toBeNull();
    });

    it.each([
      ['Inverter na horizontal', { flipX: true }],
      ['Inverter na vertical', { flipY: true }],
    ])('with Lyra and Kael selected, "%s" restyles both', async (name, style) => {
      withPortrait();
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name }));

      expect(restyled()).toEqual([{ tokenIds: [LYRA_ID, KAEL_ID], style }]);
    });

    it.each(['Borda redonda', 'Inverter na horizontal', 'Inverter na vertical'])(
      'without an image "%s" waits for one, and says so',
      async (name) => {
        await openLookOn(LYRA_ID);

        const item = screen.getByRole('menuitemcheckbox', { name });
        expect(item).toHaveAttribute('aria-disabled', 'true');
        expect(item).toHaveAccessibleDescription('Ponha uma imagem primeiro.');
      },
    );

    it('a refused restyle says why on the status line', async () => {
      commands.answerWith({ ok: false, failure: 'forbidden' });
      withPortrait();
      await openLookOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Inverter na vertical' }));
      await act(() => Promise.resolve());

      expect(interaction.getState().notice).toBe('recusado: forbidden');
    });
  });
});
