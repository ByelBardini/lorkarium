import { expect, type Page } from '@playwright/test';
import { cellCenterOf, dragBetweenCells } from './support/board-cells';
import { CAIO } from './support/dev-players';
import { test } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import {
  boardOf,
  createTableAndReadCode,
  enterFromTheList,
  joinByCodeAndEnter,
  showRoomTab,
} from './support/tables';
import { cardOf, createTokenFor, openCard, statusOf } from './support/token-cards';
import { openTokenMenuAt, openTokenSubmenu } from './support/token-menu';

// Where both tokens end up, one over the other.
const STACK = [6, 8] as const;

// Every new token lands at the center of the framed view: cell (10, 6).
async function createOnTheStack(master: Page, name: string): Promise<void> {
  await createTokenFor(master, name, 'Caio');
  await dragBetweenCells(master, [10, 6], STACK);
  await openCard(master, name);
  await expect(cardOf(master, name)).toContainText(`Coluna ${STACK[0] + 1}, linha ${STACK[1] + 1}`);
}

// A click on the stack picks the token drawn on top. The click on an empty cell first drops the
// selection, so the card read next is the one this click opened. Retried: another page's restack
// arrives over the socket.
async function expectOnTop(page: Page, name: string): Promise<void> {
  await showRoomTab(page, 'Combate');
  await expect(async () => {
    const empty = await cellCenterOf(page, 2, 2);
    await page.mouse.click(empty.x, empty.y);
    await expect(page.getByRole('region', { name: 'Token selecionado' })).toBeHidden({
      timeout: 1_000,
    });
    const stack = await cellCenterOf(page, ...STACK);
    await page.mouse.click(stack.x, stack.y);
    await expect(cardOf(page, name)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test('token stack: what the master sends back and a player brings forward is the same order on both screens, and an F5 keeps it', async ({
  newPlayerPage,
}) => {
  // Two pages drawing PixiJS without a GPU, as slow as the layers spec on the CI runner.
  test.setTimeout(180_000);
  const name = `Mesa ordem ${Date.now()}`;
  const admin = await newPlayerPage();
  const caio = await newPlayerPage();
  await signIn(admin, adminCredentials());
  const code = await createTableAndReadCode(admin, name);
  await signIn(caio, CAIO);
  await joinByCodeAndEnter(caio, code, admin);
  await enterFromTheList(admin, name);

  // Caio controls both, so the order alone decides which one a click picks.
  await createOnTheStack(admin, 'Kael');
  await createOnTheStack(admin, 'Bram');
  await expectOnTop(admin, 'Bram');
  await expectOnTop(caio, 'Bram');

  const stack = await cellCenterOf(admin, ...STACK);
  const menu = await openTokenMenuAt(admin, stack, 'Bram');
  const order = await openTokenSubmenu(menu, ['Ordem']);
  await order.getByRole('menuitem', { name: /^Enviar para trás/ }).click();
  await expectOnTop(admin, 'Kael');
  await expectOnTop(caio, 'Kael');

  await caio.reload();
  await expectOnTop(caio, 'Kael');

  // Bram is covered: Caio picks him in the list "Na cena" and brings him forward by the key.
  await openCard(caio, 'Bram');
  await boardOf(caio).focus();
  await caio.keyboard.press('Home');
  await expect(statusOf(caio)).toHaveText('Bram trazido para a frente.');
  await expectOnTop(caio, 'Bram');
  await expectOnTop(admin, 'Bram');

  await admin.reload();
  await expectOnTop(admin, 'Bram');
});
