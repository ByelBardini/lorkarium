import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PLAN_LIMITS, type TokenDto } from '@lorkarium/contracts';
import { TokenSheetItems } from '@/features/sheets/token-sheet-items';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LYRA_CHARACTER_ID, linkedLyra } from '../../support/character-fixtures';
import {
  GOBLIN_SHEET_ID,
  LYRA_SHEET_ID,
  TORMENTA_TEMPLATE_ID,
  lyraSummary,
} from '../../support/sheet-fixtures';
import {
  SHEET_ROOM_ACTION_ID,
  emitSheetChanged,
  libraryWithTormenta,
  serverSheetIs,
  sheetCreatedAs,
  sheetRoom,
} from '../../support/sheet-room-harness';
import { detailOf, VHARN } from '../../support/campaigns-api-fake';
import { vharnLibrary } from '../../support/library-fixtures';
import { kael } from '../../support/table-session-fixtures';

const SPELLS = lyraSummary({ id: GOBLIN_SHEET_ID, name: 'Magias de Lyra' });

function TokenMenu({ token, isMaster }: Readonly<{ token: TokenDto; isMaster: boolean }>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>{`Ações de ${token.name}`}</DropdownMenuTrigger>
      <DropdownMenuContent>
        <TokenSheetItems token={token} name={token.name} isMaster={isMaster} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

async function openMenu(name = 'Lyra'): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: `Ações de ${name}` }));
}

async function openSheetGroup(name = 'Lyra'): Promise<void> {
  await openMenu(name);
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Ficha' }));
}

function menuItemNames(): string[] {
  return screen.queryAllByRole('menuitem').map((item) => item.textContent ?? '');
}

describe('the player in "Ficha ▸"', () => {
  it('one readable sheet: the top has only "Ficha", and inside it "Abrir ficha" opens the tab', async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary()];
    renderItems(<TokenMenu token={linkedLyra()} isMaster={false} />);
    await openMenu();
    await screen.findByRole('menuitem', { name: 'Ficha' });
    expect(menuItemNames()).toEqual(['Ficha']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Ficha' }));
    await screen.findByRole('menuitem', { name: 'Abrir ficha' });
    expect(menuItemNames()).toEqual(['Ficha', 'Abrir ficha']);
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Abrir ficha' }));
    expect(deps.sheetsApi.ofCharacterCalls).toEqual([LYRA_CHARACTER_ID]);
    const tab = await screen.findByRole('tab', { name: 'Ficha · Lyra de Vharn' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    act(() => deps.documentWorkspace.getState().clear());
  });

  it('several sheets: "Ficha ▸" lists them by name and opens the one picked', async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary(), SPELLS];
    serverSheetIs(deps, SPELLS);
    renderItems(<TokenMenu token={linkedLyra()} isMaster={false} />);
    await openSheetGroup();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Magias de Lyra' }));
    expect(await screen.findByRole('tab', { name: 'Ficha · Magias de Lyra' })).toBeInTheDocument();
    act(() => deps.documentWorkspace.getState().clear());
  });

  it('no readable sheet: no "Ficha" in the menu', async () => {
    const { deps, renderItems } = sheetRoom();
    renderItems(<TokenMenu token={linkedLyra()} isMaster={false} />);
    await openMenu();
    await waitFor(() => expect(deps.sheetsApi.ofCharacterCalls).toHaveLength(1));
    await act(() => Promise.resolve());
    expect(screen.queryAllByRole('menuitem')).toEqual([]);
  });

  it('while the sheets are read there is no "Ficha", and it comes when they arrive', async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.holdTokenSheets = true;
    deps.sheetsApi.sheetsOfToken[kael().id] = [lyraSummary()];
    renderItems(<TokenMenu token={kael()} isMaster />);
    await openMenu('Kael');
    await waitFor(() => expect(deps.sheetsApi.heldTokenSheets).toHaveLength(1));
    expect(screen.queryByRole('menuitem', { name: 'Ficha' })).not.toBeInTheDocument();
    act(() => deps.sheetsApi.heldTokenSheets[0]?.release());
    expect(await screen.findByRole('menuitem', { name: 'Ficha' })).toBeInTheDocument();
  });

  it('reads the sheets again at each sheet:changed of the table', async () => {
    const { deps, renderItems } = sheetRoom();
    renderItems(<TokenMenu token={linkedLyra()} isMaster={false} />);
    await openMenu();
    await waitFor(() => expect(deps.sheetsApi.ofCharacterCalls).toHaveLength(1));
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary()];
    emitSheetChanged(deps, LYRA_SHEET_ID, 2);
    await waitFor(() => expect(deps.sheetsApi.ofCharacterCalls).toHaveLength(2));
    expect(await screen.findByRole('menuitem', { name: 'Ficha' })).toBeInTheDocument();
  });

  it("a free token's own sheets are read by the token route", async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfToken[kael().id] = [lyraSummary()];
    renderItems(<TokenMenu token={kael()} isMaster={false} />);
    await openSheetGroup('Kael');
    expect(await screen.findByRole('menuitem', { name: 'Abrir ficha' })).toBeInTheDocument();
    expect(deps.sheetsApi.ofTokenCalls).toEqual([kael().id]);
    expect(deps.sheetsApi.ofCharacterCalls).toEqual([]);
  });
});

describe('the master in "Ficha ▸"', () => {
  it('one sheet: Abrir, the "Nova ficha" section with templates, the "Quem vê a ficha" radio and Tirar do token', async () => {
    const { deps, renderItems } = sheetRoom();
    libraryWithTormenta(deps);
    deps.sheetsApi.sheetsOfToken[kael().id] = [lyraSummary()];
    renderItems(<TokenMenu token={kael()} isMaster />);
    await openSheetGroup('Kael');
    await screen.findByRole('menuitem', { name: 'Ficha Tormenta' });
    expect(menuItemNames()).toEqual(['Ficha', 'Abrir ficha', 'Ficha Tormenta', 'Tirar do token']);
    expect(screen.getByText('Nova ficha')).not.toHaveAttribute('role', 'menuitem');
    expect(screen.getByText('Quem vê a ficha')).not.toHaveAttribute('role', 'menuitem');
    expect(screen.getAllByRole('menuitemradio').map((radio) => radio.textContent)).toEqual([
      'Só quem controla',
      'A mesa toda (só leitura)',
    ]);
    expect(screen.getByRole('menuitemradio', { name: 'Só quem controla' })).toBeChecked();
  });

  it('no sheet: "Ficha ▸" holds only the "Nova ficha" section', async () => {
    const { deps, renderItems } = sheetRoom();
    libraryWithTormenta(deps);
    renderItems(<TokenMenu token={kael()} isMaster />);
    await openSheetGroup('Kael');
    await screen.findByRole('menuitem', { name: 'Ficha Tormenta' });
    expect(menuItemNames()).toEqual(['Ficha', 'Ficha Tormenta']);
    expect(screen.getByText('Nova ficha')).toBeInTheDocument();
    expect(screen.queryByText('Quem vê a ficha')).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('two sheets: a submenu per sheet name with Abrir / Quem vê / Tirar, and "Nova ficha" below', async () => {
    const { deps, renderItems } = sheetRoom();
    libraryWithTormenta(deps);
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary(), SPELLS];
    renderItems(<TokenMenu token={linkedLyra()} isMaster />);
    await openSheetGroup();
    await screen.findByRole('menuitem', { name: 'Ficha Tormenta' });
    expect(menuItemNames()).toEqual(['Ficha', 'Lyra de Vharn', 'Magias de Lyra', 'Ficha Tormenta']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Magias de Lyra' }));
    await screen.findByRole('menuitem', { name: 'Tirar do token' });
    expect(screen.getByRole('menuitem', { name: 'Abrir ficha' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(2);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Tirar do token' }));
    expect(deps.sheetsApi.updates).toEqual([
      { sheetId: GOBLIN_SHEET_ID, input: { actionId: SHEET_ROOM_ACTION_ID, holder: null } },
    ]);
  });

  it('picking a template makes "<template> · <token>" held by the token clicked and opens it', async () => {
    const { deps, renderItems } = sheetRoom();
    libraryWithTormenta(deps);
    sheetCreatedAs(deps, 'Ficha Tormenta · Kael');
    renderItems(<TokenMenu token={kael()} isMaster />);
    await openSheetGroup('Kael');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Ficha Tormenta' }));
    await screen.findByRole('tab', { name: 'Ficha · Ficha Tormenta · Kael' });
    expect(deps.sheetsApi.creates).toEqual([
      {
        actionId: SHEET_ROOM_ACTION_ID,
        templateId: TORMENTA_TEMPLATE_ID,
        name: 'Ficha Tormenta · Kael',
        holder: { tokenId: kael().id },
      },
    ]);
    act(() => deps.documentWorkspace.getState().clear());
  });

  it('another visibility is sent, then "Tirar do token" takes the sheet off', async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary()];
    deps.sheetsApi.updateResult = { ok: false, failure: { kind: 'offline' } };
    renderItems(<TokenMenu token={linkedLyra()} isMaster />);
    await openSheetGroup();
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'A mesa toda (só leitura)' }),
    );
    await openSheetGroup();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Tirar do token' }));
    expect(deps.sheetsApi.updates).toEqual([
      { sheetId: LYRA_SHEET_ID, input: { actionId: SHEET_ROOM_ACTION_ID, visibility: 'table' } },
      { sheetId: LYRA_SHEET_ID, input: { actionId: SHEET_ROOM_ACTION_ID, holder: null } },
    ]);
  });

  it('picking the visibility the sheet already has sends nothing', async () => {
    const { deps, renderItems } = sheetRoom();
    deps.sheetsApi.sheetsOfCharacter[LYRA_CHARACTER_ID] = [lyraSummary()];
    renderItems(<TokenMenu token={linkedLyra()} isMaster />);
    await openSheetGroup();
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Só quem controla' }));
    await act(() => Promise.resolve());
    expect(deps.sheetsApi.updates).toEqual([]);
  });

  it('a refused command is said in the room, and nothing opens', async () => {
    const { deps, renderItems } = sheetRoom();
    libraryWithTormenta(deps);
    deps.sheetsApi.createResult = { ok: false, failure: { kind: 'not_found' } };
    renderItems(<TokenMenu token={linkedLyra()} isMaster />);
    await openSheetGroup();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Ficha Tormenta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A ficha, o modelo ou o token não existe mais.',
    );
    expect(deps.documentWorkspace.getState().sheets).toEqual([]);
  });
});

describe('the library behind "Nova ficha"', () => {
  it('is read only when "Ficha" opens, showing "Carregando modelos…" until it arrives', async () => {
    const { deps, renderItems } = sheetRoom();
    const answerList = deps.libraryApi.hold('list');
    renderItems(<TokenMenu token={kael()} isMaster />);
    await openMenu('Kael');
    await screen.findByRole('menuitem', { name: 'Ficha' });
    expect(deps.libraryApi.callsOf('list')).toEqual([]);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Ficha' }));
    expect(await screen.findByRole('menuitem', { name: 'Carregando modelos…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(deps.libraryApi.callsOf('list')).toHaveLength(1);
    act(() => answerList({ ok: true, value: vharnLibrary({ sheetTemplates: [], sheets: [] }) }));
    expect(
      await screen.findByRole('menuitem', { name: 'Nenhum modelo na biblioteca' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  describe('NPC sheets and the table plan', () => {
    // Five sheets held by loose tokens: the free table's ceiling.
    const npcSheets = Array.from({ length: 5 }, (_, index) =>
      lyraSummary({
        id: `6a6a6a6a-1b1b-4c2c-8d3d-${String(index).padStart(12, '0')}`,
        name: `NPC ${index}`,
        tokenId: kael().id,
        memberId: null,
      }),
    );

    it('a free table with 5 NPC sheets offers no template, only the plan sentence', async () => {
      const { deps, renderItems } = sheetRoom(detailOf(VHARN, { limits: PLAN_LIMITS.free }));
      libraryWithTormenta(deps, npcSheets);
      renderItems(<TokenMenu token={kael()} isMaster />);
      await openSheetGroup('Kael');
      const refusal = await screen.findByRole('menuitem', {
        name: /^Esta mesa usa o plano Grátis, que permite até 5 fichas de NPC\./,
      });
      expect(refusal).toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByRole('menuitem', { name: 'Ficha Tormenta' })).not.toBeInTheDocument();
    });

    it('a linked token gives its character the sheet: no NPC ceiling', async () => {
      const { deps, renderItems } = sheetRoom(detailOf(VHARN, { limits: PLAN_LIMITS.free }));
      libraryWithTormenta(deps, npcSheets);
      renderItems(<TokenMenu token={linkedLyra()} isMaster />);
      await openSheetGroup();
      expect(await screen.findByRole('menuitem', { name: 'Ficha Tormenta' })).toBeInTheDocument();
    });

    it('a free table below 5 NPC sheets still offers the templates', async () => {
      const { deps, renderItems } = sheetRoom(detailOf(VHARN, { limits: PLAN_LIMITS.free }));
      libraryWithTormenta(deps, npcSheets.slice(1));
      renderItems(<TokenMenu token={kael()} isMaster />);
      await openSheetGroup('Kael');
      expect(await screen.findByRole('menuitem', { name: 'Ficha Tormenta' })).toBeInTheDocument();
    });
  });
});
