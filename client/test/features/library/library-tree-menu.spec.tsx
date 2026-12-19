import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { documentFixture } from '../../support/documents-fixtures';
import { NEW_GRID } from '../../support/library-api-fake';
import {
  ATO_1,
  CATACUMBAS,
  LUGARES_FIXOS,
  OSSUARIO,
  PORTRAIT,
  masterLibrary,
} from '../../support/library-fixtures';
import { openLibrary } from '../../support/library-harness';
import {
  menuItemNames,
  openCatacumbas,
  openTreeMenu,
  pickNewItemKind,
  treeArea,
  treeItem,
} from '../../support/library-tree';
import { VHARN_SCENE } from '../../support/table-session-fixtures';

describe('the context menu of the library tree', () => {
  let deps: TestDependencies;

  beforeEach(() => {
    deps = testDependencies();
  });

  function panel(): HTMLElement {
    return screen.getByRole('region', { name: 'Grid escolhido' });
  }

  async function choose(target: HTMLElement, action: string): Promise<void> {
    const menu = await openTreeMenu(target);
    await userEvent.click(within(menu).getByRole('menuitem', { name: action }));
  }

  describe('what each place offers', () => {
    it('a folder offers creating inside it, renaming, moving and deleting it', async () => {
      await openLibrary(deps);
      expect(menuItemNames(await openTreeMenu(treeItem('Ato 1')))).toEqual([
        'Criar novo item',
        'Importar modelo…',
        'Importar mapa do Daidalos…',
        'Tornar privada',
        'Renomear',
        'Mover para…',
        'Excluir pasta',
      ]);
    });

    it('a grid offers renaming, duplicating, deleting and moving it', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      expect(menuItemNames(await openTreeMenu(treeItem('Ossuário')))).toEqual([
        'Renomear',
        'Duplicar',
        'Excluir grid',
        'Mover para…',
      ]);
    });

    it('the empty area of the tree offers creating at the root', async () => {
      await openLibrary(deps);
      expect(menuItemNames(await openTreeMenu(treeArea()))).toEqual([
        'Criar novo item',
        'Importar modelo…',
        'Importar mapa do Daidalos…',
      ]);
    });

    it('the menu key on the focused item opens the menu of that item', async () => {
      await openLibrary(deps);
      treeItem('Lugares fixos').focus();
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement)) throw new Error('nothing has the focus');
      expect(menuItemNames(await openTreeMenu(focused))).toContain('Excluir pasta');
    });
  });

  describe('creating', () => {
    async function createBlank(target: HTMLElement, kind: string): Promise<void> {
      await choose(target, 'Criar novo item');
      const dialog = await pickNewItemKind(kind);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    }

    it('a grid created on a folder goes there, opens it and is picked with its name focused', async () => {
      await openLibrary(deps);
      deps.libraryApi.answer('list', {
        ok: true,
        value: masterLibrary({
          scenes: [...masterLibrary().scenes, { ...NEW_GRID, folderId: LUGARES_FIXOS.id }],
        }),
      });
      await createBlank(treeItem('Lugares fixos'), 'Grid');
      expect(deps.libraryApi.callsOf('createScene')).toEqual([[{ folderId: LUGARES_FIXOS.id }]]);
      expect(await within(panel()).findByRole('textbox', { name: 'Nome' })).toHaveFocus();
      expect(treeItem('Lugares fixos')).toHaveAttribute('aria-expanded', 'true');
      expect(treeItem('Grid sem nome')).toHaveAttribute('aria-selected', 'true');
    });

    it('a grid and a folder created on the root go without folder', async () => {
      await openLibrary(deps);
      await createBlank(treeArea(), 'Grid');
      expect(deps.libraryApi.callsOf('createScene')).toEqual([[{ folderId: null }]]);
      await choose(treeArea(), 'Criar novo item');
      const dialog = await pickNewItemKind('Pasta');
      await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Ato 3{Enter}');
      expect(deps.libraryApi.callsOf('createFolder')).toEqual([
        [{ name: 'Ato 3', parentId: null, visibility: 'public' }],
      ]);
    });

    it('creating clears the search, so what is created shows', async () => {
      await openLibrary(deps);
      await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar item' }), 'estrada');
      await createBlank(treeItem('Ato 1'), 'Grid');
      expect(screen.getByRole('searchbox', { name: 'Buscar item' })).toHaveValue('');
      expect(within(treeItem('Ato 1')).getByRole('treeitem', { name: 'Catacumbas' })).toBeVisible();
    });
  });

  describe('renaming in place', () => {
    it('a grid renamed in its item goes on Enter, and the focus goes back to the item', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      await choose(treeItem('Ossuário'), 'Renomear');
      const field = within(treeItem('Ossuário')).getByRole('textbox', { name: 'Nome do grid' });
      expect(field).toHaveValue('Ossuário');
      await userEvent.clear(field);
      await userEvent.type(field, 'Cripta{Enter}');
      expect(deps.libraryApi.callsOf('updateScene')).toEqual([[OSSUARIO.id, { name: 'Cripta' }]]);
      expect(screen.queryByRole('textbox', { name: 'Nome do grid' })).toBeNull();
      expect(treeItem('Ossuário')).toHaveFocus();
    });

    it('Esc puts the name back, and Enter on the same name sends nothing', async () => {
      await openLibrary(deps);
      await choose(treeItem('Lugares fixos'), 'Renomear');
      const field = screen.getByRole('textbox', { name: 'Nome da pasta' });
      await userEvent.clear(field);
      await userEvent.type(field, 'Cidade{Escape}');
      expect(screen.queryByRole('textbox', { name: 'Nome da pasta' })).toBeNull();
      expect(screen.getByRole('complementary', { name: 'Biblioteca' })).toBeInTheDocument();
      await choose(treeItem('Lugares fixos'), 'Renomear');
      await userEvent.type(screen.getByRole('textbox', { name: 'Nome da pasta' }), '{Enter}');
      expect(deps.libraryApi.callsOf('updateFolder')).toEqual([]);
    });

    it('a folder renamed in its item goes on Enter', async () => {
      await openLibrary(deps);
      await choose(treeItem('Lugares fixos'), 'Renomear');
      const field = screen.getByRole('textbox', { name: 'Nome da pasta' });
      await userEvent.clear(field);
      await userEvent.type(field, 'Cidade{Enter}');
      expect(deps.libraryApi.callsOf('updateFolder')).toEqual([
        [LUGARES_FIXOS.id, { name: 'Cidade' }],
      ]);
    });
  });

  describe('grids', () => {
    it('"Duplicar" copies the grid and picks the copy', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      const copy = { ...OSSUARIO, id: NEW_GRID.id, name: 'Ossuário (cópia)' };
      deps.libraryApi.answer('duplicateScene', { ok: true, value: copy });
      deps.libraryApi.answer('list', {
        ok: true,
        value: masterLibrary({ scenes: [...masterLibrary().scenes, copy] }),
      });
      await choose(treeItem('Ossuário'), 'Duplicar');
      expect(deps.libraryApi.callsOf('duplicateScene')).toEqual([[OSSUARIO.id]]);
      await waitFor(() =>
        expect(treeItem('Ossuário (cópia)')).toHaveAttribute('aria-selected', 'true'),
      );
    });

    it('"Excluir grid" asks first, with what goes with the grid, and only the button deletes', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      await choose(treeItem('Ossuário'), 'Excluir grid');
      const confirm = screen.getByRole('alertdialog', { name: 'Excluir Ossuário?' });
      expect(confirm).toHaveTextContent('Some com 14 tokens, as paredes e as luzes.');
      await userEvent.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
      expect(deps.libraryApi.callsOf('removeScene')).toEqual([]);
      await choose(treeItem('Ossuário'), 'Excluir grid');
      const again = screen.getByRole('alertdialog', { name: 'Excluir Ossuário?' });
      await userEvent.click(within(again).getByRole('button', { name: 'Excluir' }));
      await waitFor(() => expect(deps.libraryApi.callsOf('removeScene')).toEqual([[OSSUARIO.id]]));
    });

    it('on the group grid "Excluir grid" is disabled and says why', async () => {
      await openLibrary(deps);
      const menu = await openTreeMenu(treeItem(VHARN_SCENE.name));
      const remove = within(menu).getByRole('menuitem', { name: 'Excluir grid' });
      expect(remove).toHaveAttribute('aria-disabled', 'true');
      expect(remove).toHaveAccessibleDescription(
        'Leva o grupo pra outro grid antes de excluir este.',
      );
      expect(within(menu).getByRole('menuitem', { name: 'Duplicar' })).not.toHaveAttribute(
        'aria-disabled',
      );
    });
  });

  describe('folders', () => {
    it('"Tornar privada" hides the folder; a private one offers "Tornar pública"', async () => {
      await openLibrary(deps);
      await choose(treeItem('Ato 1'), 'Tornar privada');
      expect(deps.libraryApi.callsOf('updateFolder')).toEqual([
        [ATO_1.id, { visibility: 'private' }],
      ]);
    });

    it('a private folder says so in its line and offers making it public', async () => {
      const folders = masterLibrary().folders.map((folder) =>
        folder.id === ATO_1.id ? { ...folder, visibility: 'private' as const } : folder,
      );
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ folders }) });
      await openLibrary(deps);
      expect(treeItem('Ato 1')).toHaveAccessibleDescription(expect.stringContaining('privada'));
      expect(menuItemNames(await openTreeMenu(treeItem('Ato 1')))).toContain('Tornar pública');
    });

    it('deleting a private folder warns that its public items start to show', async () => {
      const folders = masterLibrary().folders.map((folder) =>
        folder.id === ATO_1.id ? { ...folder, visibility: 'private' as const } : folder,
      );
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ folders }) });
      await openLibrary(deps);
      await choose(treeItem('Ato 1'), 'Excluir pasta');
      expect(screen.getByRole('alertdialog')).toHaveTextContent(
        'Os itens públicos de dentro passam a aparecer para os jogadores.',
      );
    });

    it('"Mover para…" moves the folder, never into itself or a folder inside it', async () => {
      await openLibrary(deps);
      await choose(treeItem('Ato 1'), 'Mover para…');
      const move = screen.getByRole('dialog', { name: 'Mover Ato 1' });
      const picker = within(move).getByRole('combobox', { name: 'Para dentro de' });
      const options = within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent);
      expect(options).toEqual(['Sem pasta', 'Lugares fixos']);
      await userEvent.selectOptions(picker, LUGARES_FIXOS.id);
      await userEvent.click(within(move).getByRole('button', { name: 'Mover' }));
      expect(deps.libraryApi.callsOf('updateFolder')).toEqual([
        [ATO_1.id, { parentId: LUGARES_FIXOS.id }],
      ]);
    });

    it('"Excluir pasta" asks first and says where the grids go', async () => {
      await openLibrary(deps);
      await userEvent.click(treeItem('Ato 1'));
      await choose(treeItem('Catacumbas'), 'Excluir pasta');
      const confirm = screen.getByRole('alertdialog', { name: 'Excluir a pasta Catacumbas?' });
      expect(confirm).toHaveTextContent(
        'Os grids, as imagens e as pastas de dentro vão para Ato 1. Nenhum item é apagado.',
      );
      await userEvent.click(within(confirm).getByRole('button', { name: 'Excluir' }));
      await waitFor(() =>
        expect(deps.libraryApi.callsOf('removeFolder')).toEqual([[CATACUMBAS.id]]),
      );
    });

    it('a root folder goes to "Sem pasta"', async () => {
      await openLibrary(deps);
      await choose(treeItem('Ato 1'), 'Excluir pasta');
      expect(screen.getByRole('alertdialog', { name: 'Excluir a pasta Ato 1?' })).toHaveTextContent(
        'Os grids, as imagens e as pastas de dentro vão para Sem pasta. Nenhum item é apagado.',
      );
    });

    it('a refusal of the move goes to the status line', async () => {
      await openLibrary(deps);
      deps.libraryApi.answer('updateFolder', { ok: false, failure: { kind: 'folder_cycle' } });
      await choose(treeItem('Ato 1'), 'Mover para…');
      await userEvent.selectOptions(
        screen.getByRole('combobox', { name: 'Para dentro de' }),
        LUGARES_FIXOS.id,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Mover' }));
      const library = screen.getByRole('complementary', { name: 'Biblioteca' });
      await waitFor(() =>
        expect(within(library).getByRole('status')).toHaveTextContent(
          'Uma pasta não entra nela mesma nem numa pasta de dentro dela.',
        ),
      );
    });
  });

  describe('moving any item', () => {
    function moveDialog(name: string): HTMLElement {
      return screen.getByRole('dialog', { name: `Mover ${name}` });
    }

    async function moveTo(dialog: HTMLElement, folderId: string | null): Promise<void> {
      const picker = within(dialog).getByRole('combobox', { name: 'Para dentro de' });
      await userEvent.selectOptions(picker, folderId ?? '');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Mover' }));
    }

    function menuItem(menu: HTMLElement, name: string): HTMLElement {
      return within(menu).getByRole('menuitem', { name });
    }

    it('"Mover para…" of an image opens "Mover Retrato" and moves it into the folder picked', async () => {
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ images: [PORTRAIT] }) });
      await openLibrary(deps);
      await choose(treeItem('Retrato'), 'Mover para…');
      await moveTo(moveDialog('Retrato'), ATO_1.id);
      expect(deps.libraryApi.callsOf('updateImage')).toEqual([
        [PORTRAIT.id, { folderId: ATO_1.id }],
      ]);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('a grid moved to "Sem pasta" leaves its folder', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      await choose(treeItem('Ossuário'), 'Mover para…');
      await moveTo(moveDialog('Ossuário'), null);
      expect(deps.libraryApi.callsOf('updateScene')).toEqual([[OSSUARIO.id, { folderId: null }]]);
    });

    it('picking the folder the item is already in closes without sending', async () => {
      const retrato = { ...PORTRAIT, folderId: ATO_1.id };
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ images: [retrato] }) });
      await openLibrary(deps);
      await userEvent.click(treeItem('Ato 1'));
      await choose(treeItem('Retrato'), 'Mover para…');
      const dialog = moveDialog('Retrato');
      expect(within(dialog).getByRole('combobox', { name: 'Para dentro de' })).toHaveValue(
        ATO_1.id,
      );
      await moveTo(dialog, ATO_1.id);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(deps.libraryApi.callsOf('updateImage')).toEqual([]);
    });

    it('a document the master does not manage cannot be moved', async () => {
      const carta = documentFixture({ name: 'Carta', canManage: false });
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ documents: [carta] }) });
      await openLibrary(deps);
      const menu = await openTreeMenu(treeItem('Carta'));
      expect(menuItem(menu, 'Mover para…')).toHaveAttribute('aria-disabled', 'true');
    });

    it('a grid locked by the plan cannot be moved', async () => {
      const [cena, ...rest] = masterLibrary().scenes;
      if (!cena) throw new Error('masterLibrary() lost Cena 1');
      const scenes = [{ ...cena, planLocked: true }, ...rest];
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ scenes }) });
      await openLibrary(deps);
      const menu = await openTreeMenu(treeItem(VHARN_SCENE.name));
      expect(menuItem(menu, 'Mover para…')).toHaveAttribute('aria-disabled', 'true');
    });

    it('while reconnecting "Mover para…" of an item is disabled', async () => {
      deps.libraryApi.answer('list', { ok: true, value: masterLibrary({ images: [PORTRAIT] }) });
      await openLibrary(deps);
      deps.tableSessionApi.emit({ kind: 'status', status: 'reconnecting' });
      const menu = await openTreeMenu(treeItem('Retrato'));
      expect(menuItem(menu, 'Mover para…')).toHaveAttribute('aria-disabled', 'true');
    });

    it('the root offers no "Mover para…"', async () => {
      await openLibrary(deps);
      expect(menuItemNames(await openTreeMenu(treeArea()))).not.toContain('Mover para…');
    });
  });

  describe('on touch', () => {
    // Radix opens a ContextMenu on a touch held for 700 ms, without a `contextmenu` event.
    const RADIX_LONG_PRESS_MS = 700;

    afterEach(() => {
      vi.useRealTimers();
    });

    function holdTouch(target: HTMLElement): HTMLElement {
      vi.useFakeTimers();
      fireEvent.pointerDown(target, { pointerType: 'touch', pointerId: 1, button: 0 });
      act(() => vi.advanceTimersByTime(RADIX_LONG_PRESS_MS));
      fireEvent.pointerUp(target, { pointerType: 'touch', pointerId: 1, button: 0 });
      vi.useRealTimers();
      return screen.getByRole('menu');
    }

    async function closeMenu(menu: HTMLElement): Promise<void> {
      fireEvent.keyDown(menu, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    }

    it('holding a grid opens the menu of that grid, not the one of the root', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      expect(menuItemNames(holdTouch(treeItem('Ossuário')))).toEqual([
        'Renomear',
        'Duplicar',
        'Excluir grid',
        'Mover para…',
      ]);
    });

    it('holding a folder opens its menu, and then holding the empty area opens the root one', async () => {
      await openLibrary(deps);
      const folderMenu = holdTouch(treeItem('Lugares fixos'));
      expect(menuItemNames(folderMenu)).toContain('Excluir pasta');
      await closeMenu(folderMenu);
      expect(menuItemNames(holdTouch(treeArea()))).toEqual([
        'Criar novo item',
        'Importar modelo…',
        'Importar mapa do Daidalos…',
      ]);
    });

    it('a right click with the mouse on a grid still opens the menu of that grid', async () => {
      await openLibrary(deps);
      await openCatacumbas();
      fireEvent.pointerDown(treeItem('Ossuário'), { pointerType: 'mouse', button: 2 });
      expect(menuItemNames(await openTreeMenu(treeItem('Ossuário')))).toEqual([
        'Renomear',
        'Duplicar',
        'Excluir grid',
        'Mover para…',
      ]);
    });
  });

  it('while reconnecting every item of every menu is disabled', async () => {
    await openLibrary(deps);
    deps.tableSessionApi.emit({ kind: 'status', status: 'reconnecting' });
    for (const target of [treeItem('Ato 1'), treeItem('Cena 1'), treeArea()]) {
      const menu = await openTreeMenu(target);
      for (const item of within(menu).getAllByRole('menuitem')) {
        expect(item).toHaveAttribute('aria-disabled', 'true');
      }
      fireEvent.keyDown(menu, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    }
  });
});
