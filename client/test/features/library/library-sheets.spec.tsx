import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { SheetDto, SheetSummaryDto } from '@lorkarium/contracts';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { VHARN } from '../../support/campaigns-api-fake';
import { charactersSynced, kaelCharacter } from '../../support/character-fixtures';
import { DataTransferFake } from '../../support/data-transfer-fake';
import { ATO_1, masterLibrary, playerLibrary } from '../../support/library-fixtures';
import { openLibrary, type LibraryRoomOptions } from '../../support/library-harness';
import {
  menuItemNames,
  newItemDialog,
  openTreeMenu,
  pickLibraryType,
  pickNewItemKind,
  startHeaderNewItem,
  treeItem,
  treeItemNames,
} from '../../support/library-tree';
import {
  GOBLIN_SHEET_ID,
  LYRA_SHEET_ID,
  SPARE_SHEET_ID,
  TORMENTA_TEMPLATE_ID,
  lyraSummary,
  sheetWrite,
  spareSummary,
} from '../../support/sheet-fixtures';
import { tormentaSummary } from '../../support/sheet-template-fixtures';
import {
  ANA_AT_TABLE,
  biaJoined,
  CAIO_AT_TABLE,
  duda,
  lyra,
  vharnBoard,
  vharnState,
} from '../../support/table-session-fixtures';

const CAIO = CAIO_AT_TABLE.userId;
const GOBLIN_TOKEN_ID = '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
// Caio's character (Kael), a token's on the grid, and one nobody holds.
const CAIO_SHEET = lyraSummary({ name: 'Kael de Vharn', memberId: CAIO, folderId: ATO_1.id });
const GOBLIN_SHEET = lyraSummary({
  id: GOBLIN_SHEET_ID,
  name: 'Goblin chefe',
  tokenId: GOBLIN_TOKEN_ID,
  memberId: null,
});
const SPARE = spareSummary();

function withSheets(sheets: readonly SheetSummaryDto[] = [CAIO_SHEET, GOBLIN_SHEET, SPARE]) {
  const deps = testDependencies();
  deps.libraryApi.answer('list', {
    ok: true,
    value: masterLibrary({ sheetTemplates: [tormentaSummary()], sheets: [...sheets] }),
  });
  return deps;
}

// The characters name Caio's; the group grid has the goblin.
async function openWithHolders(deps: TestDependencies, options: LibraryRoomOptions = {}) {
  const room = await openLibrary(deps, options);
  act(() => {
    deps.tableSessionApi.emitToCharacters(VHARN.id, charactersSynced(2, kaelCharacter()));
    deps.tableSessionApi.emit({
      kind: 'board',
      state: vharnBoard({ version: 5, tokens: [lyra({ id: GOBLIN_TOKEN_ID, name: 'Goblin' })] }),
    });
  });
  return room;
}

const SKIPPED_NOTICE = 'A ficha foi dada. Não couberam: ES (limite de 8 barras).';

function caioSheet(): SheetDto {
  return { ...CAIO_SHEET, values: {}, canEdit: true, canManage: true };
}

function givenWith(skippedBars: string[]) {
  return { ok: true as const, value: sheetWrite(caioSheet(), 'update', 'a', skippedBars) };
}

async function filterSheets(): Promise<void> {
  await pickLibraryType('Fichas');
}

describe('sheets in the library', () => {
  it('"Fichas" shows the sheets with their folders, each saying who holds it and who reads it', async () => {
    const spareForTable = spareSummary({ id: 'f0a1b2c3-d4e5-4f6a-8b7c-9d0e1f2a3b4c' });
    const deps = withSheets([
      ...[CAIO_SHEET, GOBLIN_SHEET, SPARE],
      { ...spareForTable, name: 'Ficha aberta', visibility: 'table' },
    ]);
    await openWithHolders(deps);
    await filterSheets();
    expect(treeItemNames()).toEqual([
      ...['Ato 1', 'Kael de Vharn', 'Goblin chefe', 'Ficha reserva', 'Ficha aberta'],
    ]);
    expect(treeItem('Kael de Vharn')).toHaveAccessibleDescription(
      'Ficha · de Caio (Kael) · Só quem controla',
    );
    expect(treeItem('Goblin chefe')).toHaveAccessibleDescription(
      'Ficha · token Goblin · Só quem controla',
    );
    expect(treeItem('Ficha reserva')).toHaveAccessibleDescription('Ficha · sem dono · Só mestres');
    expect(treeItem('Ficha aberta')).toHaveAccessibleDescription(
      'Ficha · sem dono · A mesa toda (só leitura)',
    );
  });

  it('picking a sheet shows it with only "Abrir ficha em janela"; a double click opens its tab behind the library', async () => {
    const deps = withSheets();
    const { router } = await openWithHolders(deps);
    await userEvent.click(treeItem('Ficha reserva'));
    const panel = screen.getByRole('region', { name: 'Ficha escolhida' });
    expect(within(panel).getByText('Ficha · sem dono · Só mestres')).toBeInTheDocument();
    expect(within(panel).getByText('Modelo · Ficha Tormenta')).toBeInTheDocument();
    expect(
      within(panel)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Abrir ficha em janela']);
    await userEvent.dblClick(treeItem('Ficha reserva'));
    expect(deps.documentWorkspace.getState().sheets.map(({ sheetId }) => sheetId)).toEqual([
      SPARE_SHEET_ID,
    ]);
    expect(router.state.location.pathname).toBe(`/campaigns/${VHARN.id}/table/library`);
    act(() => deps.documentWorkspace.getState().clear());
  });

  it('"Abrir ficha em janela" opens its window and leaves the library open', async () => {
    const deps = withSheets();
    const { router } = await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Abrir ficha em janela' }));
    expect(deps.chatWindowHost.calls.map(({ url }) => url)).toEqual([
      '/chat-window.html?panel=sheet',
    ]);
    expect(router.state.location.pathname).toBe(`/campaigns/${VHARN.id}/table/library`);
    act(() => deps.documentWorkspace.getState().clear());
  });

  it('a player sees only the sheets the server gave them, with the "Fichas" filter, and Enter opens one', async () => {
    const deps = testDependencies();
    deps.libraryApi.answer('list', { ok: true, value: playerLibrary({ sheets: [lyraSummary()] }) });
    await openLibrary(deps, { role: 'player' });
    await filterSheets();
    expect(treeItemNames()).toEqual(['Lyra de Vharn']);
    await userEvent.click(treeItem('Lyra de Vharn'));
    const panel = screen.getByRole('region', { name: 'Ficha escolhida' });
    expect(within(panel).queryByText(/^Modelo ·/u)).not.toBeInTheDocument();
    treeItem('Lyra de Vharn').focus();
    await userEvent.keyboard('{Enter}');
    expect(deps.documentWorkspace.getState().sheets.map(({ sheetId }) => sheetId)).toEqual([
      LYRA_SHEET_ID,
    ]);
    act(() => deps.documentWorkspace.getState().clear());
  });

  it("the master's menu on a sheet: open, rename, give, take, who sees, delete", async () => {
    const deps = withSheets();
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    expect(menuItemNames(menu)).toEqual([
      'Abrir ficha',
      'Abrir ficha em janela',
      'Renomear',
      'Dar a',
      'Tirar do dono',
      'Quem vê a ficha',
      'Excluir ficha…',
      'Mover para…',
    ]);
    expect(within(menu).getByRole('menuitem', { name: 'Tirar do dono' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('"Dar a ▸ Caio (Kael)" gives the sheet to the player', async () => {
    const deps = withSheets();
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Dar a' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Caio (Kael)' }));
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    expect(deps.sheetsApi.updates[0]).toEqual({
      sheetId: SPARE_SHEET_ID,
      input: { actionId: expect.any(String), holder: { memberId: CAIO } },
    });
  });

  it('"Dar a" offers a player who joined after the room opened, with or without a token', async () => {
    const deps = withSheets();
    const late = duda({ role: 'player', name: 'Ovelha' });
    await openWithHolders(deps, { state: vharnState({ members: [ANA_AT_TABLE] }) });
    act(() => {
      const member = { ...late, online: true as const, awaySince: null };
      deps.tableSessionApi.emit({ kind: 'memberJoined', event: biaJoined({ member }) });
    });
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Dar a' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Ovelha' }));
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    expect(deps.sheetsApi.updates[0]?.input).toMatchObject({ holder: { memberId: late.userId } });
    expect(screen.queryByRole('menuitem', { name: /^Caio/ })).toBeNull();
  });

  it('giving a sheet whose template bars did not all fit says which ones in the status line', async () => {
    const deps = withSheets();
    deps.sheetsApi.updateResult = givenWith(['ES']);
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Dar a' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Caio (Kael)' }));
    expect(await screen.findByText(SKIPPED_NOTICE)).toHaveClass('text-foreground');
  });

  it('giving a sheet whose bars all fit says nothing about bars', async () => {
    const deps = withSheets();
    deps.sheetsApi.updateResult = givenWith([]);
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Dar a' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Caio (Kael)' }));
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    expect(screen.queryByText(/Não couberam/)).not.toBeInTheDocument();
  });

  it('"Tirar do dono" and "Quem vê ▸ A mesa toda" change the sheet held by a token', async () => {
    const deps = withSheets();
    await openWithHolders(deps);
    await userEvent.click(
      within(await openTreeMenu(treeItem('Goblin chefe'))).getByRole('menuitem', {
        name: 'Tirar do dono',
      }),
    );
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    const menu = await openTreeMenu(treeItem('Goblin chefe'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Quem vê a ficha' }));
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'A mesa toda (só leitura)' }),
    );
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(2));
    expect(deps.sheetsApi.updates.map(({ sheetId, input }) => [sheetId, input])).toEqual([
      [GOBLIN_SHEET_ID, { actionId: expect.any(String), holder: null }],
      [GOBLIN_SHEET_ID, { actionId: expect.any(String), visibility: 'table' }],
    ]);
  });

  it('"Renomear" renames in place, as a sheet name', async () => {
    const deps = withSheets();
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Renomear' }));
    const field = await screen.findByRole('textbox', { name: 'Nome da ficha' });
    expect(field).toHaveAttribute('maxLength', '60');
    await userEvent.clear(field);
    await userEvent.type(field, 'Capitão da guarda{Enter}');
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    expect(deps.sheetsApi.updates[0]?.input).toEqual({
      actionId: expect.any(String),
      name: 'Capitão da guarda',
    });
  });

  it('"Excluir ficha…" asks first and then deletes it', async () => {
    const deps = withSheets();
    deps.sheetsApi.removeResult = { ok: true, value: null };
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ficha reserva'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Excluir ficha…' }));
    const question = await screen.findByRole('alertdialog', { name: 'Excluir Ficha reserva?' });
    expect(deps.sheetsApi.removes).toEqual([]);
    await userEvent.click(within(question).getByRole('button', { name: 'Excluir' }));
    await waitFor(() =>
      expect(deps.sheetsApi.removes).toEqual([
        { sheetId: SPARE_SHEET_ID, input: { actionId: expect.any(String) } },
      ]),
    );
  });

  it('dragging a sheet onto a folder moves it', async () => {
    const deps = withSheets();
    await openWithHolders(deps);
    const transfer = new DataTransferFake();
    fireEvent.dragStart(treeItem('Ficha reserva'), { dataTransfer: transfer });
    fireEvent.drop(treeItem('Ato 1'), { dataTransfer: transfer });
    await waitFor(() => expect(deps.sheetsApi.updates).toHaveLength(1));
    expect(deps.sheetsApi.updates[0]).toEqual({
      sheetId: SPARE_SHEET_ID,
      input: { actionId: expect.any(String), folderId: ATO_1.id },
    });
  });
});

describe('a new sheet from the library', () => {
  async function fillNewSheet(name: string, holder: string): Promise<HTMLElement> {
    const dialog = await newItemDialog();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Nome' }), name);
    expect(within(dialog).getByRole('combobox', { name: 'Modelo' })).toHaveTextContent(
      'Ficha Tormenta',
    );
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Dono' }));
    await userEvent.click(await screen.findByRole('option', { name: holder }));
    return dialog;
  }

  it('"Criar item ▸ Nova ficha" asks it at the root for the player chosen, then picks it, opening the folder the list shows it in', async () => {
    const deps = withSheets([]);
    deps.sheetsApi.createResult = {
      ok: true,
      value: {
        sheet: { ...CAIO_SHEET, values: {}, canEdit: true, canManage: true },
        receipt: {
          ...{ actionId: 'a', sheetId: CAIO_SHEET.id, version: 0 },
          ...{ operation: 'create', skippedBars: [] },
        },
      },
    };
    await openWithHolders(deps);
    deps.libraryApi.answer('list', {
      ok: true,
      value: masterLibrary({ sheetTemplates: [tormentaSummary()], sheets: [CAIO_SHEET] }),
    });
    await startHeaderNewItem('Ficha');
    const dialog = await fillNewSheet('Kael de Vharn', 'Caio (Kael)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(deps.sheetsApi.creates).toHaveLength(1));
    expect(deps.sheetsApi.creates[0]).toEqual({
      actionId: expect.any(String),
      templateId: TORMENTA_TEMPLATE_ID,
      name: 'Kael de Vharn',
      folderId: null,
      holder: { memberId: CAIO },
    });
    await waitFor(() => expect(treeItem('Kael de Vharn')).toHaveAttribute('aria-selected', 'true'));
  });

  it('"Criar novo item" of a folder makes it there, held by nobody', async () => {
    const deps = withSheets([]);
    await openWithHolders(deps);
    const menu = await openTreeMenu(treeItem('Ato 1'));
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Criar novo item' }));
    await pickNewItemKind('Ficha');
    const dialog = await fillNewSheet('Capitão', 'Ninguém');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(deps.sheetsApi.creates).toHaveLength(1));
    expect(deps.sheetsApi.creates[0]).toEqual({
      actionId: expect.any(String),
      templateId: TORMENTA_TEMPLATE_ID,
      name: 'Capitão',
      folderId: ATO_1.id,
    });
  });

  it('a new sheet given to a player whose bars did not all fit says which ones', async () => {
    const deps = withSheets([]);
    deps.sheetsApi.createResult = {
      ok: true,
      value: sheetWrite(caioSheet(), 'create', 'a', ['MP', 'ES']),
    };
    await openWithHolders(deps);
    await startHeaderNewItem('Ficha');
    const dialog = await fillNewSheet('Kael de Vharn', 'Caio (Kael)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    expect(
      await screen.findByText('A ficha foi dada. Não couberam: MP, ES (limite de 8 barras).'),
    ).toBeInTheDocument();
  });

  it('a blank name cannot be sent, and a refusal is said in the status line', async () => {
    const deps = withSheets([]);
    deps.sheetsApi.createResult = { ok: false, failure: { kind: 'member_not_found' } };
    await openWithHolders(deps);
    const dialog = await startHeaderNewItem('Ficha');
    expect(within(dialog).getByRole('button', { name: 'Criar' })).toBeDisabled();
    await fillNewSheet('Kael de Vharn', 'Caio (Kael)');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    expect(await screen.findByText('Esse jogador não está mais na mesa.')).toBeInTheDocument();
  });
});
