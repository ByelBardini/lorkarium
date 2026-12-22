import type { BoardStateDto } from '@lorkarium/contracts';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand/vanilla';
import { TokenContextMenu, type TokenMenuRequest } from '@/features/board/token-context-menu';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import { createCharactersStore } from '@/stores/characters-store';
import { VHARN } from '../../support/campaigns-api-fake';
import { charactersSynced, lyraCharacter } from '../../support/character-fixtures';
import { towerStairs } from '../../support/portal-fixtures';
import { lyraSummary } from '../../support/sheet-fixtures';
import { sheetRoom } from '../../support/sheet-room-harness';
import { TableBoardCommandsFake } from '../../support/table-board-commands-fake';
import {
  BIA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  kael,
  lyra,
  vharnBoard,
  VHARN_GRID,
} from '../../support/table-session-fixtures';

const GOBLIN_ID = '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f';

describe('TokenContextMenu', () => {
  let board: StoreApi<BoardStore>;
  let interaction: StoreApi<BoardInteractionStore>;
  let commands: TableBoardCommandsFake;
  let closed: number;
  let conditionTargets: Array<readonly string[]>;
  let imageOf: string[];
  let auraOf: string[];
  let framingOf: string[];

  beforeEach(() => {
    board = createBoardStore(VHARN.id, () => undefined);
    const goblin = lyra({ id: GOBLIN_ID, name: 'Goblin', layer: 'objects' });
    board
      .getState()
      .apply({ kind: 'board', state: vharnBoard({ tokens: [lyra(), kael(), goblin] }) });
    commands = new TableBoardCommandsFake();
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: (failure) => `recusado: ${failure}`,
    });
    interaction.getState().allowLayerChoice(true);
    closed = 0;
    conditionTargets = [];
    imageOf = [];
    auraOf = [];
    framingOf = [];
  });

  function openOn(tokenId: string): void {
    const request: TokenMenuRequest = { tokenId, x: 120, y: 80 };
    render(
      <TokenContextMenu
        request={request}
        board={board}
        interaction={interaction}
        onApplyCondition={(tokenIds) => conditionTargets.push(tokenIds)}
        onChangeImage={(tokenId) => imageOf.push(tokenId)}
        onChangeAura={(tokenId) => auraOf.push(tokenId)}
        onFrameRound={(tokenId) => framingOf.push(tokenId)}
        onClose={() => (closed += 1)}
      />,
    );
  }

  async function openLayerGroup(): Promise<void> {
    await userEvent.click(screen.getByRole('menuitem', { name: 'Camada' }));
  }

  it('"Camada" on the Goblin holds the three layers, the one of the token checked', async () => {
    openOn(GOBLIN_ID);
    expect(screen.getByRole('menu', { name: 'Ações de Goblin' })).not.toBeNull();
    expect(screen.queryByRole('menuitemradio', { name: 'Objetos' })).toBeNull();

    await openLayerGroup();

    const radios = screen.getAllByRole('menuitemradio');
    expect(radios.map((radio) => radio.textContent)).toEqual(['Tokens', 'Objetos', 'Fundo']);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('a player who may not choose the layer has no "Camada"', () => {
    interaction.getState().allowLayerChoice(false);
    openOn(LYRA_ID);

    expect(screen.queryByRole('menuitem', { name: 'Camada' })).toBeNull();
  });

  it('on a token of a selection of three, "Objetos" moves the three', async () => {
    interaction.getState().selectMany([LYRA_ID, KAEL_ID, GOBLIN_ID], { additive: false });
    openOn(KAEL_ID);
    await openLayerGroup();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Objetos' }));
    expect(commands.sentAs('setTokenLayer').map(({ fields }) => fields)).toEqual([
      { tokenIds: [LYRA_ID, KAEL_ID, GOBLIN_ID], layer: 'objects' },
    ]);
    expect(closed).toBe(1);
  });

  it('on a token outside the selection, only that token moves', async () => {
    interaction.getState().selectMany([LYRA_ID, GOBLIN_ID], { additive: false });
    openOn(KAEL_ID);
    await openLayerGroup();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fundo' }));
    expect(commands.sentAs('setTokenLayer').map(({ fields }) => fields)).toEqual([
      { tokenIds: [KAEL_ID], layer: 'background' },
    ]);
  });

  it('Esc closes it without sending anything', async () => {
    openOn(LYRA_ID);
    await userEvent.keyboard('{Escape}');
    expect(closed).toBe(1);
    expect(commands.sent).toEqual([]);
  });

  it('a refused change says why on the status line', async () => {
    commands.answerWith({ ok: false, failure: 'forbidden' });
    openOn(LYRA_ID);
    await openLayerGroup();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fundo' }));
    await act(() => Promise.resolve());
    expect(interaction.getState().notice).toBe('recusado: forbidden');
  });

  it('"Aplicar condição…" on a token of the selection asks for the whole selection', async () => {
    interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
    openOn(KAEL_ID);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Aplicar condição…' }));
    expect(conditionTargets).toEqual([[LYRA_ID, KAEL_ID]]);
    expect(closed).toBe(1);
  });

  it('"Aplicar condição…" on a token outside the selection asks for that token alone', async () => {
    interaction.getState().selectMany([LYRA_ID, GOBLIN_ID], { additive: false });
    openOn(KAEL_ID);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Aplicar condição…' }));
    expect(conditionTargets).toEqual([[KAEL_ID]]);
  });

  describe('"Morto", for whoever controls the token', () => {
    it('marks a living token defeated, with or without an image', async () => {
      openOn(KAEL_ID);

      const dead = screen.getByRole('menuitemcheckbox', { name: 'Morto' });
      expect(dead).toHaveAttribute('aria-checked', 'false');
      await userEvent.click(dead);

      expect(commands.sentAs('restyleTokens').map(({ fields }) => fields)).toEqual([
        { tokenIds: [KAEL_ID], style: { defeated: true } },
      ]);
    });

    it('on a defeated token of the selection, brings the whole selection back', async () => {
      const fallen = { defeated: true };
      board.getState().apply({
        kind: 'board',
        state: vharnBoard({ tokens: [lyra(fallen), kael(fallen)] }),
      });
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      openOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Morto' }));

      expect(commands.sentAs('restyleTokens').map(({ fields }) => fields)).toEqual([
        { tokenIds: [LYRA_ID, KAEL_ID], style: { defeated: false } },
      ]);
    });
  });

  describe('"Luz acesa", for whoever controls the token', () => {
    const TORCH = { bright: 4, dim: 4, color: null, angle: 360 };

    function withTokens(...tokens: ReturnType<typeof lyra>[]): void {
      board.getState().apply({ kind: 'board', state: vharnBoard({ tokens }) });
    }

    it('the menu of Bia on her Lyra with the torch lit has "Luz acesa" checked', () => {
      interaction.getState().allowLayerChoice(false);
      withTokens(lyra({ light: TORCH, lightLit: true, canControl: true }));
      openOn(LYRA_ID);

      expect(screen.getByRole('menuitemcheckbox', { name: 'Luz acesa' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('clicking it puts out the light of Lyra', async () => {
      withTokens(lyra({ light: TORCH, lightLit: true, canControl: true }));
      openOn(LYRA_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Luz acesa' }));

      expect(commands.sentAs('restyleTokens').map(({ fields }) => fields)).toEqual([
        { tokenIds: [LYRA_ID], style: { lightLit: false } },
      ]);
    });

    it('a token without light has no "Luz acesa"', () => {
      withTokens(lyra({ light: null, canControl: true }));
      openOn(LYRA_ID);

      expect(screen.queryByRole('menuitemcheckbox', { name: 'Luz acesa' })).toBeNull();
    });

    it('a player who does not control the token has no "Luz acesa"', () => {
      interaction.getState().allowLayerChoice(false);
      withTokens(lyra({ light: TORCH, canControl: false }));
      openOn(LYRA_ID);

      expect(screen.queryByRole('menuitemcheckbox', { name: 'Luz acesa' })).toBeNull();
    });

    it('the master lights a brazier token on the objects layer that was out', async () => {
      const brazier = lyra({ id: GOBLIN_ID, name: 'Braseiro', layer: 'objects' });
      withTokens({ ...brazier, light: TORCH, lightLit: false, canControl: true });
      openOn(GOBLIN_ID);

      await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Luz acesa' }));

      expect(commands.sentAs('restyleTokens').map(({ fields }) => fields)).toEqual([
        { tokenIds: [GOBLIN_ID], style: { lightLit: true } },
      ]);
    });
  });

  // The main token is now only the token of one's character: nobody chooses it.
  it('Bia, in the control of Kael, is offered no "Tornar principal"', () => {
    const viewer = { userId: BIA_AT_TABLE.userId, role: 'player' as const };
    board
      .getState()
      .apply({ kind: 'board', state: vharnBoard({ viewer, tokens: [lyra(), kael()] }) });
    openOn(KAEL_ID);
    expect(screen.queryByRole('menuitem', { name: /Tornar principal/ })).toBeNull();
  });

  describe('"Tornar invisível" / "Tornar visível" (master)', () => {
    const invisible = () => screen.queryByRole('menuitem', { name: 'Tornar invisível' });
    const visible = () => screen.queryByRole('menuitem', { name: 'Tornar visível' });

    function withTokens(...tokens: ReturnType<typeof lyra>[]): void {
      board.getState().apply({ kind: 'board', state: vharnBoard({ tokens }) });
    }

    it('the master with Lyra and Kael selected hides both, in one command', async () => {
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      openOn(KAEL_ID);

      expect(visible()).toBeNull();
      await userEvent.click(screen.getByRole('menuitem', { name: 'Tornar invisível' }));

      expect(commands.sentAs('setTokensHidden').map(({ fields }) => fields)).toEqual([
        { tokenIds: [LYRA_ID, KAEL_ID], hidden: true },
      ]);
      expect(closed).toBe(1);
    });

    it('with one hidden and one visible selected, both items show; "Tornar visível" shows the hidden one', async () => {
      withTokens(lyra({ hidden: true }), kael());
      interaction.getState().selectMany([LYRA_ID, KAEL_ID], { additive: false });
      openOn(LYRA_ID);

      expect(invisible()).not.toBeNull();
      await userEvent.click(screen.getByRole('menuitem', { name: 'Tornar visível' }));

      expect(commands.sentAs('setTokensHidden').map(({ fields }) => fields)).toEqual([
        { tokenIds: [LYRA_ID], hidden: false },
      ]);
    });

    it('on a token outside the selection, only that one is hidden', async () => {
      interaction.getState().selectMany([LYRA_ID], { additive: false });
      openOn(KAEL_ID);

      await userEvent.click(screen.getByRole('menuitem', { name: 'Tornar invisível' }));

      expect(commands.sentAs('setTokensHidden').map(({ fields }) => fields)).toEqual([
        { tokenIds: [KAEL_ID], hidden: true },
      ]);
    });

    it('Bia, a player in the control of Lyra, has neither item', () => {
      const viewer = { userId: BIA_AT_TABLE.userId, role: 'player' as const };
      board.getState().apply({ kind: 'board', state: vharnBoard({ viewer, tokens: [lyra()] }) });
      interaction.getState().allowLayerChoice(false);
      openOn(LYRA_ID);

      expect(invisible()).toBeNull();
      expect(visible()).toBeNull();
    });
  });
});

describe('TokenContextMenu, "Salvar na minha lista…"', () => {
  function openWith(token: ReturnType<typeof lyra>, saved: string[]): void {
    const board = createBoardStore(VHARN.id, () => undefined);
    board.getState().apply({ kind: 'board', state: vharnBoard({ tokens: [token] }) });
    const commands = new TableBoardCommandsFake();
    const interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands,
      describeRefusal: String,
    });
    render(
      <TokenContextMenu
        request={{ tokenId: token.id, x: 10, y: 10 }}
        board={board}
        interaction={interaction}
        onApplyCondition={() => undefined}
        onChangeImage={() => undefined}
        onChangeAura={() => undefined}
        onFrameRound={() => undefined}
        onSaveToken={(tokenId) => saved.push(tokenId)}
        onClose={() => undefined}
      />,
    );
  }

  it('on a token the viewer controls, the item opens the save dialog for it', async () => {
    const saved: string[] = [];
    openWith(lyra(), saved);

    await userEvent.setup().click(screen.getByRole('menuitem', { name: 'Salvar na minha lista…' }));

    expect(saved).toEqual([lyra().id]);
  });

  it('on a token the viewer does not control, there is no such item', () => {
    openWith(lyra({ canControl: false }), []);

    expect(
      screen.queryByRole('menuitem', { name: 'Salvar na minha lista…' }),
    ).not.toBeInTheDocument();
  });
});

describe('TokenContextMenu, the top level and its groups', () => {
  const TORCH = { bright: 4, dim: 4, color: null, angle: 360 };
  const BIA_VIEWER = { userId: BIA_AT_TABLE.userId, role: 'player' as const };
  let interaction: StoreApi<BoardInteractionStore>;

  function openWith(
    tokens: ReturnType<typeof lyra>[],
    tokenId = KAEL_ID,
    viewer?: typeof BIA_VIEWER,
    portals: BoardStateDto['portals'] = [],
  ): void {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfToken[KAEL_ID] = [lyraSummary()];
    const board = createBoardStore(VHARN.id, () => undefined);
    board
      .getState()
      .apply({ kind: 'board', state: vharnBoard({ tokens, portals, ...(viewer && { viewer }) }) });
    const characters = createCharactersStore(VHARN.id, () => undefined);
    characters.getState().apply(charactersSynced(1, lyraCharacter()));
    renderItems(
      <TokenContextMenu
        request={{ tokenId, x: 10, y: 10 }}
        board={board}
        interaction={interaction}
        onApplyCondition={() => undefined}
        onChangeImage={() => undefined}
        onChangeAura={() => undefined}
        onFrameRound={() => undefined}
        onEditToken={() => undefined}
        onEditPatrol={() => undefined}
        onSaveToken={() => undefined}
        characters={{ store: characters, onConfirmLink: () => undefined }}
        onClose={() => undefined}
      />,
    );
  }

  function topLevel(name = 'Kael'): string[] {
    const menu = screen.getByRole('menu', { name: `Ações de ${name}` });
    const items = menu.querySelectorAll('[role^="menuitem"]');
    return [...items].map((item) => item.textContent ?? '');
  }

  function separators(name = 'Kael'): number {
    return within(screen.getByRole('menu', { name: `Ações de ${name}` })).queryAllByRole(
      'separator',
    ).length;
  }

  beforeEach(() => {
    interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands: new TableBoardCommandsFake(),
      describeRefusal: String,
    });
    interaction.getState().allowLayerChoice(true);
  });

  it('the master on Kael alone: the short top, then the five groups in order, then "Salvar…"', async () => {
    openWith([lyra(), kael()]);
    await screen.findByRole('menuitem', { name: 'Ficha' });

    expect(topLevel()).toEqual([
      'Editar token…',
      'Aplicar condição…',
      'Morto',
      'Tornar invisível',
      'Ficha',
      'Personagem',
      'Aparência',
      'Patrulha',
      'Ordem',
      'Camada',
      'Salvar na minha lista…',
    ]);
    expect(separators()).toBe(3);
  });

  it('a token with light has "Luz acesa" right after "Morto"', async () => {
    openWith([kael({ light: TORCH, lightLit: true })]);
    await screen.findByRole('menuitem', { name: 'Ficha' });

    const names = topLevel();
    expect(names[names.indexOf('Morto') + 1]).toBe('Luz acesa');
  });

  it('Bia, who controls Lyra but may not edit it, gets "Aparência" and none of the master groups', () => {
    interaction.getState().allowLayerChoice(false);
    openWith([lyra({ createdBy: null })], LYRA_ID, BIA_VIEWER);

    expect(topLevel('Lyra')).toEqual([
      'Aplicar condição…',
      'Morto',
      'Aparência',
      'Ordem',
      'Salvar na minha lista…',
    ]);
  });

  it('on a token standing on a portal, "Atravessar portal" comes first, apart from the rest', () => {
    interaction.getState().allowLayerChoice(false);
    openWith([lyra({ col: 5, row: 4, createdBy: null })], LYRA_ID, BIA_VIEWER, [towerStairs()]);

    expect(topLevel('Lyra').slice(0, 2)).toEqual(['Atravessar portal', 'Aplicar condição…']);
    expect(separators('Lyra')).toBe(3);
  });

  it('on a selection of three, only what acts on all of them stays', async () => {
    const goblin = lyra({ id: '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f', name: 'Goblin' });
    interaction.getState().selectMany([LYRA_ID, KAEL_ID, goblin.id], { additive: false });
    openWith([lyra(), kael(), goblin]);
    await act(() => Promise.resolve());

    expect(topLevel()).toEqual([
      'Aplicar condição…',
      'Morto',
      'Tornar invisível',
      'Aparência',
      'Patrulha',
      'Ordem',
      'Camada',
    ]);
    expect(separators()).toBe(1);
  });
});
