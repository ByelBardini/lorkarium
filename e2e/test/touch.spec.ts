import { fileURLToPath } from 'node:url';
import { expect, type BrowserContextOptions, type Locator, type Page } from '@playwright/test';
import { cellCenterOf } from './support/board-cells';
import {
  chooseNewItemKind,
  createFolder,
  gridItemOf,
  openLibrary,
  openNewItem,
} from './support/library';
import { test } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import { boardOf, createTableAndReadCode, enterFromTheList } from './support/tables';
import { sceneTokensOf, statusOf } from './support/token-cards';
import { tokenMenuOf } from './support/token-menu';
import { PHONE, touchOf } from './support/touch';

// The seeded admin's name comes from the env: any name but the "Alguém" of an unknown author.
const ADMIN_PINGED_5_4 = /^(?!Alguém ).+ marcou um ponto \(coluna 5, linha 4\)\.$/;
const PORTRAIT = fileURLToPath(new URL('./fixtures/library-portrait.png', import.meta.url));

function zoomPercentOf(page: Page): Promise<number> {
  return page
    .getByRole('toolbar', { name: 'Ferramentas do tabuleiro' })
    .getByText(/^\d+\s?%$/)
    .textContent()
    .then((text) => Number.parseInt(text ?? '', 10));
}

async function createToken(master: Page, name: string): Promise<void> {
  await master.getByRole('button', { name: 'Novo token' }).click();
  const dialog = master.getByRole('dialog', { name: 'Novo token' });
  await dialog.getByLabel('Nome').fill(name);
  await dialog.getByRole('button', { name: 'Criar token' }).click();
  await expect(dialog).toBeHidden();
}

async function createImage(library: Locator, name: string): Promise<void> {
  await openNewItem(library);
  const form = await chooseNewItemKind(library.page(), 'Imagem');
  await form.getByRole('textbox', { name: 'Nome', exact: true }).fill(name);
  await form.getByLabel('Arquivo de imagem').setInputFiles(PORTRAIT);
  await expect(form.getByRole('img', { name: 'Imagem escolhida' })).toBeVisible();
  await form.getByRole('button', { name: 'Criar', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(gridItemOf(library, name)).toBeVisible();
}

// On the phone the room panel is a dialog over the board: open it, read, close it by Esc.
async function expectNothingSelected(phone: Page, token: string): Promise<void> {
  await phone.getByRole('button', { name: 'Painel', exact: true }).click();
  const panel = phone.getByRole('dialog', { name: 'Painel da mesa' });
  const combat = panel.getByRole('tab', { name: 'Combate', exact: true });
  if ((await combat.getAttribute('aria-selected')) !== 'true') await combat.click();
  await expect(sceneTokensOf(phone).filter({ hasText: token })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await phone.keyboard.press('Escape');
  await expect(panel).toBeHidden();
}

/** The master's table and session made at the desk (the phone layout folds the home's
 *  navigation), then the same session in the room on a phone. */
async function deskAndPhone(
  newPlayerPage: (options?: BrowserContextOptions) => Promise<Page>,
  name: string,
): Promise<Readonly<{ desk: Page; phone: Page }>> {
  const desk = await newPlayerPage();
  await signIn(desk, adminCredentials());
  await createTableAndReadCode(desk, name);
  await enterFromTheList(desk, name);
  const storageState = await desk.context().storageState();
  const phone = await newPlayerPage({ ...PHONE, storageState });
  await phone.goto(desk.url());
  await expect(boardOf(phone)).toBeVisible();
  return { desk, phone };
}

test('the phone moves the board with one finger, zooms with two and opens the token menu by holding', async ({
  newPlayerPage,
}) => {
  const { desk, phone } = await deskAndPhone(newPlayerPage, `Mesa toque ${Date.now()}`);
  await createToken(desk, 'Zed');
  const touch = await touchOf(phone);

  // Held still on an empty cell, the finger pings: the desk hears it on its status line.
  await touch.hold(await cellCenterOf(phone, 4, 3), 600);
  await expect(statusOf(desk)).toHaveText(ADMIN_PINGED_5_4);
  await expect(tokenMenuOf(phone, 'Zed')).toHaveCount(0);

  // Zed is born at the center cell (10, 6); above the scene the board is empty. Dragged 120 px
  // down there, the board brings Zed 120 px down: holding on that spot finds him.
  const zed = await cellCenterOf(phone, 10, 6);
  await touch.drag({ x: zed.x, y: zed.y - 300 }, { x: zed.x, y: zed.y - 180 });
  await expectNothingSelected(phone, 'Zed');
  await touch.hold({ x: zed.x, y: zed.y + 120 }, 600);
  await expect(tokenMenuOf(phone, 'Zed')).toBeVisible();
  await phone.keyboard.press('Escape');
  await expect(tokenMenuOf(phone, 'Zed')).toBeHidden();

  // Two fingers spreading apart zoom in.
  await phone.getByRole('button', { name: 'Enquadrar cena (0)' }).click();
  const fit = await zoomPercentOf(phone);
  await touch.pinch({ x: zed.x, y: zed.y - 100 }, 60, 240);
  await expect.poll(() => zoomPercentOf(phone)).toBeGreaterThan(fit);
});

test('the phone opens a library item menu by holding it and moves the item into a folder', async ({
  newPlayerPage,
}) => {
  const { desk, phone } = await deskAndPhone(newPlayerPage, `Mesa toque biblioteca ${Date.now()}`);
  const shelf = await openLibrary(desk);
  await createFolder(shelf, 'Retratos');
  await createImage(shelf, 'Kaoru');
  const folderKey = await gridItemOf(shelf, 'Retratos').getAttribute('data-tree-key');

  // Radix opens the menu after 700 ms of a still finger; the native drag stays off on touch.
  const library = await openLibrary(phone, { narrow: true });
  const kaoru = await gridItemOf(library, 'Kaoru').boundingBox();
  if (!kaoru) throw new Error('the "Kaoru" row of the phone library has no box');
  const touch = await touchOf(phone);
  await touch.hold({ x: kaoru.x + 40, y: kaoru.y + kaoru.height / 2 }, 900, 'cancel');
  await expect(phone.getByRole('menuitem', { name: 'Excluir imagem', exact: true })).toBeVisible();
  await phone.getByRole('menuitem', { name: 'Mover para…', exact: true }).tap();

  const dialog = phone.getByRole('dialog', { name: 'Mover Kaoru' });
  await dialog.getByLabel('Para dentro de').selectOption({ label: 'Retratos' });
  const moved = phone.waitForResponse(
    (answer) => answer.request().method() === 'PATCH' && /\/library-images\//.test(answer.url()),
  );
  await dialog.getByRole('button', { name: 'Mover', exact: true }).tap();
  const image: Readonly<{ folderId: string | null }> = await (await moved).json();
  expect(image.folderId).toBe(folderKey);
  await expect(dialog).toBeHidden();
  // The folder stays closed: Kaoru leaves the root and shows one level down once it opens.
  await expect(gridItemOf(library, 'Kaoru')).toHaveCount(0);
  await gridItemOf(library, 'Retratos').tap();
  await expect(gridItemOf(library, 'Kaoru')).toHaveAttribute('aria-level', '2');
});
