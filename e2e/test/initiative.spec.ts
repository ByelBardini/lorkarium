import { expect, type Locator, type Page } from '@playwright/test';
import { chatFeedOf, openChatTable, sendChat } from './support/chat';
import { createCombatToken, trackerEntriesOf, trackerEntryOf, turnLineOf } from './support/combat';
import { BIA, CAIO } from './support/dev-players';
import { test } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import {
  chooseFromTableMenu,
  createTableAndReadCode,
  enterFromTheList,
  joinByCodeAndEnter,
  showRoomTab,
} from './support/tables';

function historyOf(page: Page): Locator {
  return page.getByRole('list', { name: 'Histórico de rolagens' }).getByRole('listitem');
}

function promptOf(page: Page): Locator {
  return page.getByRole('region', { name: 'Role sua iniciativa' });
}

// The total of a roll in the history, once the dice stop ("…" first, then a number).
async function rolledTotalOf(page: Page, label: string): Promise<string> {
  const total = historyOf(page).filter({ hasText: label }).first().getByTestId('roll-total');
  await expect(total).toHaveText(/^-?\d+$/, { timeout: 30_000 });
  return (await total.textContent()) ?? '';
}

// The master's own field of the entry: the number the tracker shows to whoever runs the table.
function masterInitiativeOf(admin: Page, name: string): Locator {
  return admin
    .getByRole('list', { name: 'Ordem de iniciativa' })
    .getByRole('textbox', { name: `Iniciativa de ${name}` });
}

// "Jogadores rolam a própria iniciativa" with the formula, saved, and back in the room.
async function letPlayersRoll(admin: Page, formula: string): Promise<void> {
  await chooseFromTableMenu(admin, 'Configurações da mesa');
  const form = admin.getByRole('form', { name: 'Configurações da mesa' });
  await form.getByRole('switch', { name: 'Jogadores rolam a própria iniciativa' }).click();
  await form.getByLabel('Fórmula de iniciativa').fill(formula);
  const bar = admin.getByRole('region', { name: 'Alterações da mesa' });
  await bar.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(bar.getByRole('status')).toHaveText('Tudo salvo.');
  await admin.getByRole('link', { name: 'Voltar à mesa' }).click();
  await showRoomTab(admin, 'Combate');
}

async function rollFromPrompt(page: Page, name: string, modifier: string): Promise<void> {
  const prompt = promptOf(page);
  await prompt.getByLabel(`Modificador de iniciativa de ${name}`).fill(modifier);
  await prompt.getByRole('button', { name: 'Rolar', exact: true }).click();
}

async function valueOf(field: Locator): Promise<number> {
  await expect(field).toHaveValue(/^\d+$/);
  return Number(await field.inputValue());
}

test('a roll comment: /r 1d20+5:iniciativa do joão labels the roll for Caio; 41 characters are refused and the draft stays', async ({
  newPlayerPage,
}) => {
  test.setTimeout(120_000);
  const { bia, caio } = await openChatTable(newPlayerPage, true);
  if (!caio) throw new Error('expected Caio at the chat table');
  await sendChat(bia, '/r 1d20+5:iniciativa do joão');
  await expect(chatFeedOf(caio)).toContainText('Bia · iniciativa do joão');
  await showRoomTab(caio, 'Dados');
  await expect(historyOf(caio).first()).toContainText('Bia · iniciativa do joão');

  const tooLong = `/r 1d20:${'a'.repeat(41)}`;
  const field = bia.getByRole('combobox', { name: 'Mensagem' });
  await field.fill(tooLong);
  await bia.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(bia.getByText('Comentário da rolagem: até 40 caracteres.')).toBeVisible();
  await expect(field).toHaveValue(tooLong);
});

test('players roll their own initiative: the prompt, "Rolar depois" across an F5, "Rolar NPCs" and "Começar rodada 1"', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const name = `Mesa iniciativa ${Date.now()}`;
  const admin = await newPlayerPage();
  const bia = await newPlayerPage();
  const caio = await newPlayerPage();
  await signIn(admin, adminCredentials());
  const code = await createTableAndReadCode(admin, name);
  await enterFromTheList(admin, name);
  await letPlayersRoll(admin, '1d20');
  for (const [page, who] of [
    [bia, BIA],
    [caio, CAIO],
  ] as const) {
    await signIn(page, who);
    await joinByCodeAndEnter(page, code, admin);
    await showRoomTab(page, 'Combate');
  }

  await createCombatToken(admin, 'Kael', 'Bia');
  await createCombatToken(admin, 'Lyra', 'Caio');
  await createCombatToken(admin, 'Goblin', null, 'Inimigo');
  await expect(admin.getByText('3 tokens na cena')).toBeVisible();

  // Everyone blank: the combat is born in "Rolando iniciativa", with nobody on turn.
  await admin.getByRole('button', { name: 'Iniciar combate' }).click();
  await admin.getByRole('button', { name: 'Começar combate' }).click();
  await expect(admin.getByText('Rolando iniciativa')).toBeVisible();
  await expect(admin.getByText('Faltam 3')).toBeVisible();

  // Bia rolls Kael by the prompt; the total in the tracker is the one in the history.
  await rollFromPrompt(bia, 'Kael', '5');
  await expect(promptOf(bia)).toBeHidden();
  await showRoomTab(caio, 'Dados');
  const kael = await rolledTotalOf(caio, 'Iniciativa · Kael');
  await showRoomTab(caio, 'Combate');
  await expect(trackerEntryOf(caio, 'Kael')).toContainText(kael);
  await expect(masterInitiativeOf(admin, 'Kael')).toHaveValue(kael);
  // Bia only reads Kael's initiative: no field, no die.
  const biaTracker = bia.getByRole('list', { name: 'Ordem de iniciativa' });
  await expect(biaTracker.getByRole('textbox', { name: 'Iniciativa de Kael' })).toHaveCount(0);
  await expect(biaTracker.getByRole('button', { name: 'Rolar iniciativa de Kael' })).toHaveCount(0);
  await expect(trackerEntryOf(bia, 'Kael')).toContainText(kael);

  // Caio sets it aside; the F5 brings the prompt back, and he rolls Lyra from it.
  await promptOf(caio).getByRole('button', { name: 'Rolar depois' }).click();
  await expect(promptOf(caio)).toBeHidden();
  await caio.reload();
  await expect(promptOf(caio)).toBeVisible();
  await rollFromPrompt(caio, 'Lyra', '');
  await expect(promptOf(caio)).toBeHidden();
  await valueOf(masterInitiativeOf(admin, 'Lyra'));

  await admin.getByRole('button', { name: 'Rolar NPCs' }).click();
  await expect(admin.getByText('1 NPC rolado.')).toBeVisible();
  await expect(admin.getByText('Todos rolaram')).toBeVisible();

  const totals = new Map<string, number>();
  for (const who of ['Kael', 'Lyra', 'Goblin'])
    totals.set(who, await valueOf(masterInitiativeOf(admin, who)));
  const highest = Math.max(...totals.values());
  const first = [...totals].filter(([, value]) => value === highest).map(([who]) => who);

  await admin.getByRole('button', { name: 'Começar rodada 1' }).click();
  const turn = new RegExp(`^Rodada 1 · Vez de (${first.join('|')})$`);
  for (const page of [admin, bia, caio]) await expect(turnLineOf(page)).toHaveText(turn);
  // The master types in the field; the players read the box.
  await expect(trackerEntriesOf(admin).first().getByRole('textbox')).toHaveValue(String(highest));
  for (const page of [bia, caio])
    await expect(trackerEntriesOf(page).first()).toContainText(String(highest));
});
