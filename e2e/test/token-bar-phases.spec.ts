import { expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { BIA } from './support/dev-players';
import { test } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import { createTableAndReadCode, enterFromTheList, joinByCodeAndEnter } from './support/tables';
import { cardOf, createTokenFor, openCard } from './support/token-cards';

const HURT_IMAGE = fileURLToPath(new URL('./fixtures/token.png', import.meta.url));

// "Editar token": the PV (10 / 10) in "Barras", then in "Formas" (no form yet: "Aparência normal")
// one phase "até 50%" with the image.
async function addPvAndHurtPhase(admin: Page): Promise<void> {
  await openCard(admin, 'Thoren');
  await cardOf(admin, 'Thoren').getByRole('button', { name: 'Editar token' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Editar token' });
  await dialog.getByRole('tab', { name: /^Barras/ }).click();
  await dialog.getByRole('button', { name: 'Nova barra' }).click();
  await dialog.getByRole('tab', { name: /^Formas/ }).click();
  await dialog.getByRole('button', { name: 'Nova fase' }).click();
  await dialog.getByLabel('Arquivo da imagem da fase').setInputFiles(HURT_IMAGE);
  await expect(dialog.getByRole('button', { name: 'Trocar imagem da fase' })).toBeVisible();
  await expect(dialog.getByLabel('Até (%)', { exact: true })).toHaveValue('50');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
}

async function setPv(page: Page, value: string): Promise<void> {
  await cardOf(page, 'Thoren').getByRole('button', { name: 'Editar PV de Thoren' }).dblclick();
  const current = page.getByRole('dialog', { name: 'PV' }).getByRole('textbox', { name: 'Atual' });
  await current.fill(value);
  await current.press('Enter');
}

function cardImageOf(page: Page) {
  return cardOf(page, 'Thoren').locator('img[src^="/api/assets/"]').first();
}

test('bar phases: the master gives Thoren an "até 50%" phase; PV 4 shows its image to both, PV 9 brings the initials back', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const name = `Mesa fases ${Date.now()}`;
  const admin = await newPlayerPage();
  const bia = await newPlayerPage();
  await signIn(admin, adminCredentials());
  const code = await createTableAndReadCode(admin, name);
  await signIn(bia, BIA);
  await joinByCodeAndEnter(bia, code, admin);
  await enterFromTheList(admin, name);

  await createTokenFor(admin, 'Thoren', 'Bia');
  await addPvAndHurtPhase(admin);
  await openCard(bia, 'Thoren');
  await expect(cardImageOf(bia)).toHaveCount(0);

  await setPv(bia, '4');
  await expect(cardOf(admin, 'Thoren')).toContainText('4 / 10');
  await expect(cardImageOf(bia)).toBeVisible();
  await openCard(admin, 'Thoren');
  await expect(cardImageOf(admin)).toBeVisible();

  await setPv(bia, '9');
  await expect(cardOf(admin, 'Thoren')).toContainText('9 / 10');
  await expect(cardImageOf(bia)).toHaveCount(0);
});
