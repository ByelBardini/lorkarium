import { expect, type Locator, type Page } from '@playwright/test';
import { BIA, CAIO } from './dev-players';
import { campaignIdOf } from './sheets';
import { adminCredentials, signIn } from './sign-in';
import {
  boardOf,
  chooseFromTableMenu,
  createTableAndReadCode,
  enterFromTheList,
  joinByCodeAndEnter,
  showRoomTab,
} from './tables';

export type CustomDiceTable = Readonly<{
  name: string;
  campaignId: string;
  admin: Page;
  bia: Page;
  caio: Page;
}>;

/** The admin's table (no plan ceiling) with Bia and Caio as players, everyone in the room on the
 *  "Dados" tab, so the tray already holds the table's catalog before any die exists.
 *
 *  Example: `const { admin, bia, caio } = await openCustomDiceTable(newPlayerPage)` */
export async function openCustomDiceTable(
  newPlayerPage: () => Promise<Page>,
): Promise<CustomDiceTable> {
  const name = `Mesa dados da mesa ${Date.now()}`;
  const [admin, bia, caio] = [await newPlayerPage(), await newPlayerPage(), await newPlayerPage()];
  await signIn(admin, adminCredentials());
  const code = await createTableAndReadCode(admin, name);
  for (const [page, who] of [
    [bia, BIA],
    [caio, CAIO],
  ] as const) {
    await signIn(page, who);
    await joinByCodeAndEnter(page, code, admin);
  }
  await enterFromTheList(admin, name);
  for (const page of [admin, bia, caio]) await openDiceTab(page);
  return { name, campaignId: campaignIdOf(admin), admin, bia, caio };
}

/** Waits for the room's board and shows the "Dados" tab.
 *
 *  Example: `await openDiceTab(bia)` */
export async function openDiceTab(page: Page): Promise<void> {
  await expect(boardOf(page)).toBeVisible();
  await showRoomTab(page, 'Dados');
}

/** The master's "Dados da mesa" of the table menu: the page of the table's dice, loaded.
 *
 *  Example: `await openCustomDicePage(admin)` */
export async function openCustomDicePage(master: Page): Promise<void> {
  await chooseFromTableMenu(master, 'Dados da mesa');
  await expect(master).toHaveURL(/\/table\/custom-dice$/);
  await expect(master.getByLabel('Carregando os dados…')).toHaveCount(0);
}

/** "Novo símbolo" on the page of the table's dice: the name, the default color and, when given,
 *  the symbol it cancels ("Anula"); waits for the chip on the strip.
 *
 *  Example: `await createSymbolOnPage(admin, 'Pressão', 'Controle')` */
export async function createSymbolOnPage(
  master: Page,
  name: string,
  cancels: string | null = null,
): Promise<void> {
  await master.getByRole('button', { name: 'Novo símbolo' }).click();
  const dialog = master.getByRole('dialog', { name: 'Novo símbolo' });
  await dialog.getByLabel('Nome').fill(name);
  if (cancels !== null) {
    await dialog.getByRole('combobox', { name: 'Anula' }).click();
    await master.getByRole('option', { name: cancels, exact: true }).click();
  }
  await dialog.getByRole('button', { name: 'Criar símbolo' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    master
      .getByRole('region', { name: 'Símbolos da mesa' })
      .getByRole('button', { name: `Editar o símbolo ${name}` }),
  ).toBeVisible();
}

export type MixedDieOnPage = Readonly<{
  name: string;
  code: string;
  shape: 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';
  faces: number;
  /** Every face is mixed: "Dá" this symbol, "Ou dá" the other. */
  gives: string;
  orGives: string;
}>;

/** "Novo dado" on the page: name, code, shape and every face mixed between two symbols, so any
 *  roll of it waits for a pick; waits for the card.
 *
 *  Example: `await createMixedDieOnPage(admin, { name: 'Lork d8', code: 'L8', shape: 'd8', faces: 8, gives: 'Precisão', orGives: 'Controle' })` */
export async function createMixedDieOnPage(master: Page, die: MixedDieOnPage): Promise<void> {
  await master.getByRole('button', { name: 'Novo dado' }).click();
  const sheet = master.getByRole('dialog', { name: 'Novo dado' });
  await sheet.getByLabel('Nome').fill(die.name);
  await sheet.getByLabel('Código').fill(die.code);
  await sheet.getByRole('combobox', { name: 'Forma' }).click();
  await master.getByRole('option', { name: die.shape, exact: true }).click();
  for (let face = 1; face <= die.faces; face += 1) await makeFaceMixed(sheet, face, die);
  await sheet.getByRole('button', { name: 'Criar dado' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(master.getByRole('button', { name: `Editar ${die.name}` })).toBeVisible();
}

async function makeFaceMixed(sheet: Locator, face: number, die: MixedDieOnPage): Promise<void> {
  await sheet
    .getByRole('radiogroup', { name: 'Face em edição' })
    .getByRole('radio', { name: `Face ${face}`, exact: true })
    .click();
  await sheet
    .getByRole('group', { name: 'Dá', exact: true })
    .getByRole('button', { name: die.gives, exact: true })
    .click();
  await sheet.getByRole('switch', { name: /^Face mista/ }).click();
  await sheet
    .getByRole('group', { name: 'Ou dá', exact: true })
    .getByRole('button', { name: die.orGives, exact: true })
    .click();
}

/** A symbol written straight through `POST /api/campaigns/:c/custom-dice/symbols` with the
 *  master's cookie; answers its id.
 *
 *  Example: `const precisao = await createSymbolByApi(admin, campaignId, 'Precisão')` */
export async function createSymbolByApi(
  master: Page,
  campaignId: string,
  name: string,
): Promise<string> {
  const response = await master.request.post(`/api/campaigns/${campaignId}/custom-dice/symbols`, {
    data: { name, color: 'gold', cancels: null },
  });
  expect(response.status(), `symbol ${name} in ${campaignId}`).toBe(201);
  const id: unknown = Reflect.get(Object(await response.json()), 'id');
  if (typeof id !== 'string')
    throw new Error(`symbol ${name}: expected { id }, received ${String(id)}`);
  return id;
}

/** A die written straight through `POST /api/campaigns/:c/custom-dice`, every face labeled
 *  `<prefix><n>` and giving one `symbolId`.
 *
 *  Example: `await createLabeledDieByApi(admin, campaignId, { code: 'L8', name: 'Lork d8', faces: 8, labelPrefix: 'P', symbolId })` */
export async function createLabeledDieByApi(
  master: Page,
  campaignId: string,
  die: Readonly<{ code: string; name: string; faces: 8; labelPrefix: string; symbolId: string }>,
): Promise<void> {
  const faces = Array.from({ length: die.faces }, (_, index) => ({
    label: `${die.labelPrefix}${index + 1}`,
    imageAssetId: null,
    options: [{ symbols: [{ symbolId: die.symbolId, count: 1 }], value: null }],
  }));
  const response = await master.request.post(`/api/campaigns/${campaignId}/custom-dice`, {
    data: { code: die.code, name: die.name, shape: 'd8', faces },
  });
  expect(response.status(), `die ${die.code} in ${campaignId}`).toBe(201);
}

/** The "Dados da mesa" row of the tray on the "Dados" tab: one button per die of the table.
 *
 *  Example: `await expect(tableDiceOf(bia).getByRole('button', { name: 'Adicionar Lork d8' })).toContainText('dL8')` */
export function tableDiceOf(page: Page): Locator {
  return page
    .getByRole('tabpanel', { name: 'Dados' })
    .getByRole('group', { name: 'Dados da mesa' });
}

/** The newest roll of the history on the "Dados" tab.
 *
 *  Example: `await expect(newestRollOf(caio).getByTestId('roll-total')).toContainText('Precisão')` */
export function newestRollOf(page: Page): Locator {
  return page.getByRole('list', { name: 'Histórico de rolagens' }).getByRole('listitem').first();
}

/** Types `expression` into the "Fórmula" of the "Dados" tab and rolls it.
 *
 *  Example: `await rollFormula(bia, '2dL8')` */
export async function rollFormula(page: Page, expression: string): Promise<void> {
  const panel = page.getByRole('tabpanel', { name: 'Dados' });
  await panel.getByLabel('Fórmula').fill(expression);
  await panel.getByRole('button', { name: 'Rolar', exact: true }).click();
}

/** Picks `option` on every "Face mista N" of the newest roll's choice and confirms.
 *
 *  Example: `await chooseEveryMixedFace(bia, 2, 'Precisão')` */
export async function chooseEveryMixedFace(
  page: Page,
  mixedFaces: number,
  option: string,
): Promise<void> {
  const box = newestRollOf(page).getByRole('group', { name: /Escolha as faces mistas/ });
  await expect(box).toBeVisible({ timeout: 30_000 });
  const confirm = box.getByRole('button', { name: 'Confirmar escolha' });
  for (let face = 1; face <= mixedFaces; face += 1) {
    await expect(confirm).toBeDisabled();
    await box
      .getByRole('radiogroup', { name: `Face mista ${face}` })
      .getByRole('radio', { name: option, exact: true })
      .click();
  }
  await confirm.click();
}
