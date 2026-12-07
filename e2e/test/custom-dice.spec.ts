import { expect } from '@playwright/test';
import {
  chooseEveryMixedFace,
  createLabeledDieByApi,
  createMixedDieOnPage,
  createSymbolByApi,
  createSymbolOnPage,
  newestRollOf,
  openCustomDicePage,
  openCustomDiceTable,
  rollFormula,
  tableDiceOf,
} from './support/custom-dice';
import { BIA } from './support/dev-players';
import { test } from './support/player-pages';
import { setPlanOf } from './support/plans';
import {
  createTemplateByApi,
  newSheetOnToken,
  openSheetFromCard,
  openSheetTable,
  sheetFilesOf,
  type SheetSourceCode,
} from './support/sheets';
import { adminCredentials, signIn } from './support/sign-in';
import { chooseFromTableMenu, createTableAndReadCode, enterFromTheList } from './support/tables';

test('dado personalizado: the master makes the d8 of Lork on "Dados da mesa", Bia sees it live, rolls 2dL8, picks the mixed faces and Caio sees the final count', async ({
  newPlayerPage,
}) => {
  test.setTimeout(240_000);
  const { admin, bia, caio } = await openCustomDiceTable(newPlayerPage);

  await openCustomDicePage(admin);
  await createSymbolOnPage(admin, 'Precisão');
  await createSymbolOnPage(admin, 'Controle');
  await createSymbolOnPage(admin, 'Pressão', 'Controle');
  await createMixedDieOnPage(admin, {
    name: 'Lork d8',
    code: 'L8',
    shape: 'd8',
    faces: 8,
    gives: 'Precisão',
    orGives: 'Controle',
  });

  // No reload: the tray learns the die from `customDice:changed`.
  await expect(tableDiceOf(bia).getByRole('button', { name: 'Adicionar Lork d8' })).toContainText(
    'dL8',
  );
  await rollFormula(bia, '2dL8');
  await expect(newestRollOf(caio)).toContainText('Bia');
  await expect(newestRollOf(caio).getByTestId('roll-total')).toBeVisible({ timeout: 30_000 });
  await chooseEveryMixedFace(bia, 2, 'Precisão');

  // The admin stays on the page of the table's dice; Caio only watches and Bia rolled.
  for (const page of [caio, bia]) {
    const total = newestRollOf(page).getByTestId('roll-total');
    await expect(total).toHaveText(/^2\s*Precisão$/);
  }
  await expect(
    newestRollOf(bia).getByRole('group', { name: /Escolha as faces mistas/ }),
  ).toHaveCount(0);
});

test('dado personalizado: a code the table lacks is refused under "Fórmula" and "Rolar" waits', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const { bia } = await openCustomDiceTable(newPlayerPage);
  const panel = bia.getByRole('tabpanel', { name: 'Dados' });

  await panel.getByLabel('Fórmula').fill('1dX');
  await expect(panel.getByText('A mesa não tem o dado dX.', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Rolar', exact: true })).toBeDisabled();
});

test('dado personalizado: on a table whose owner is on Grátis the page says the Narrador opens it', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const admin = await newPlayerPage();
  const bia = await newPlayerPage();
  await signIn(admin, adminCredentials());
  await signIn(bia, BIA);
  const name = `Mesa grátis dados ${Date.now()}`;
  await createTableAndReadCode(bia, name);
  await setPlanOf(admin, 'bia', 'free');
  try {
    await enterFromTheList(bia, name);
    await chooseFromTableMenu(bia, 'Dados da mesa');
    await expect(
      bia.getByText('Dados personalizados estão disponíveis a partir do plano Narrador.'),
    ).toBeVisible();
    await expect(bia.getByRole('region', { name: 'Símbolos da mesa' })).toHaveCount(0);
  } finally {
    await setPlanOf(admin, 'bia', 'amigo_do_dono');
  }
});

const LORK_SHEET: SheetSourceCode = {
  name: 'Ficha Lork dados',
  files: sheetFilesOf(
    `<button type="button" id="rolar">Rolar L8</button>
<p id="face">…</p>`,
    '',
    `lorkarium.ready();
document.getElementById('rolar').addEventListener('click', async () => {
  const rolagem = await lorkarium.dice.roll({ expression: '1dL8', label: 'Teste' });
  const { symbols } = await lorkarium.dice.custom.list();
  const dado = rolagem.dice[0];
  const simbolo = symbols.find((s) => s.id === dado.face.options[0].symbols[0].symbolId);
  document.getElementById('face').textContent = dado.custom + ' · ' + dado.face.label + ' · ' + simbolo.name;
});`,
  ),
};

test('dado personalizado: a sheet rolls 1dL8 and reads the face label and the symbol name through the SDK', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const { admin, bia, campaignId } = await openSheetTable(newPlayerPage, false);
  const precisao = await createSymbolByApi(admin, campaignId, 'Precisão');
  await createLabeledDieByApi(admin, campaignId, {
    code: 'L8',
    name: 'Lork d8',
    faces: 8,
    labelPrefix: 'P',
    symbolId: precisao,
  });
  await createTemplateByApi(admin, campaignId, LORK_SHEET);
  const { name: sheetName } = await newSheetOnToken(admin, 'Lyra', LORK_SHEET.name);

  const sheet = await openSheetFromCard(bia, 'Lyra', sheetName);
  await sheet.getByRole('button', { name: 'Rolar L8' }).click();
  await expect(sheet.locator('#face')).toHaveText(/^L8 · P[1-8] · Precisão$/, { timeout: 30_000 });
});
