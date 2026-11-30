import { PLAN_LIMITS, type SavedRollFolderDto } from '@lorkarium/contracts';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { SavedRollsList } from '@/features/dice/saved-rolls-list';
import { useSavedRolls } from '@/features/dice/use-saved-rolls';
import { VHARN } from '../../support/campaigns-api-fake';
import { DataTransferFake } from '../../support/data-transfer-fake';
import { ACERTO, BENCAO } from '../../support/dice-fixtures';
import { SavedRollsApiFake } from '../../support/saved-rolls-api-fake';
import { onTablePlan } from '../../support/table-plan';

const RACA: SavedRollFolderDto = {
  id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  name: 'Raça',
  parentId: null,
};
const ELFO: SavedRollFolderDto = {
  id: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
  name: 'Elfo',
  parentId: RACA.id,
};
const ORIGINAL: SavedRollFolderDto = {
  id: '3c4d5e6f-7a8b-4c9d-0e1f-2a3b4c5d6e7f',
  name: 'Original',
  parentId: null,
};

let api: SavedRollsApiFake;
let user: UserEvent;

beforeEach(() => {
  api = new SavedRollsApiFake();
  user = userEvent.setup();
  api.folders.set(VHARN.id, [RACA, ELFO, ORIGINAL]);
  api.rolls.set(VHARN.id, [{ ...ACERTO, folderId: ELFO.id }, BENCAO]);
});

function ListHarness() {
  const saved = useSavedRolls(VHARN.id, api);
  return (
    <SavedRollsList
      saved={saved}
      onRoll={() => {}}
      rollDisabled={false}
      onAddToTray={() => {}}
      fitsInTray={() => true}
    />
  );
}

async function showList(): Promise<void> {
  render(onTablePlan(PLAN_LIMITS.lenda, <ListHarness />));
  await screen.findByRole('button', { name: 'Rolar Bênção' });
}

function folderRow(name: string): HTMLElement {
  const row = screen.getByRole('button', { name: new RegExp(`^Pasta ${name},`) }).closest('li');
  if (!row) throw new Error(`no row for folder ${name}: expected an <li> around its button`);
  return row;
}

function folderHandle(name: string): HTMLElement {
  const handle = screen.getByRole('button', { name: new RegExp(`^Pasta ${name},`) }).parentElement;
  if (!handle) throw new Error(`no header for folder ${name}`);
  return handle;
}

function drag(source: HTMLElement, target: HTMLElement): void {
  const dataTransfer = new DataTransferFake();
  fireEvent.dragStart(source, { dataTransfer });
  fireEvent.dragEnter(target, { dataTransfer });
  fireEvent.dragOver(target, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });
  fireEvent.dragEnd(source, { dataTransfer });
}

describe('SavedRollsList with subfolders', () => {
  it('a folder counts the rolls of its subfolders, and opening it shows the subfolder', async () => {
    await showList();

    expect(screen.getByRole('button', { name: 'Pasta Raça, 1 rolagem' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Pasta Elfo/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Pasta Raça, 1 rolagem' }));
    const subfolders = screen.getByRole('list', { name: 'Subpastas de Raça' });

    expect(within(subfolders).getByRole('button', { name: 'Pasta Elfo, 1 rolagem' })).toBeVisible();
  });

  it('"Nova subpasta" creates the folder under that folder', async () => {
    await showList();

    await user.click(screen.getByRole('button', { name: 'Nova subpasta em Original' }));
    await user.type(screen.getByRole('textbox', { name: 'Nome da pasta' }), 'Anão{Enter}');

    expect(api.answers.callsOf('createFolder')).toEqual([{ name: 'Anão', parentId: ORIGINAL.id }]);
    const subfolders = await screen.findByRole('list', { name: 'Subpastas de Original' });
    expect(within(subfolders).getByRole('button', { name: /^Pasta Anão/ })).toBeVisible();
  });

  it('dragging a roll onto a folder moves it there', async () => {
    await showList();
    const bencao = screen.getByRole('button', { name: 'Rolar Bênção' }).closest('li');

    drag(bencao as HTMLElement, folderRow('Original'));

    await waitFor(() =>
      expect(api.answers.callsOf('update')).toEqual([
        { savedRollId: BENCAO.id, changes: { folderId: ORIGINAL.id } },
      ]),
    );
  });

  it('dragging a folder onto another puts it, with its subtree, inside', async () => {
    await showList();

    drag(folderHandle('Raça'), folderRow('Original'));

    await waitFor(() =>
      expect(api.answers.callsOf('updateFolder')).toEqual([
        { folderId: RACA.id, changes: { parentId: ORIGINAL.id } },
      ]),
    );
  });

  it('a folder cannot be dropped inside its own subfolder: no drop, no request', async () => {
    await showList();
    await user.click(screen.getByRole('button', { name: 'Pasta Raça, 1 rolagem' }));
    const dataTransfer = new DataTransferFake();

    fireEvent.dragStart(folderHandle('Raça'), { dataTransfer });
    const elfo = folderRow('Elfo');
    expect(elfo).toHaveAttribute('aria-dropeffect', 'none');
    fireEvent.drop(elfo, { dataTransfer });

    expect(api.answers.callsOf('updateFolder')).toEqual([]);
  });

  it('dropping a subfolder on the list area takes it out of every folder', async () => {
    await showList();
    await user.click(screen.getByRole('button', { name: 'Pasta Raça, 1 rolagem' }));
    const area = screen.getByRole('list', { name: 'Pastas de rolagens' }).parentElement;

    drag(folderHandle('Elfo'), area as HTMLElement);

    await waitFor(() =>
      expect(api.answers.callsOf('updateFolder')).toEqual([
        { folderId: ELFO.id, changes: { parentId: null } },
      ]),
    );
  });

  it('"Mover pasta" offers only the places it fits and moves it', async () => {
    await showList();

    await user.click(screen.getByRole('button', { name: 'Mover pasta Raça' }));

    expect(screen.getByRole('menuitem', { name: 'Fora de pastas' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Elfo' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'Original' }));

    expect(api.answers.callsOf('updateFolder')).toEqual([
      { folderId: RACA.id, changes: { parentId: ORIGINAL.id } },
    ]);
  });

  it('deleting a subfolder says its content goes up, and the roll lands in the parent', async () => {
    await showList();
    await user.click(screen.getByRole('button', { name: 'Pasta Raça, 1 rolagem' }));

    await user.click(screen.getByRole('button', { name: 'Apagar pasta Elfo' }));
    expect(screen.getByText(/sobem para a pasta de cima/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Apagar' }));

    const inRaca = await screen.findByRole('list', { name: 'Rolagens em Raça' });
    expect(within(inRaca).getByRole('button', { name: 'Rolar Acerto' })).toBeVisible();
  });
});
