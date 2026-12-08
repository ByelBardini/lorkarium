import { expect, type Locator, type Page } from '@playwright/test';
import { chooseController } from './token-cards';

/** The entries of the tracker, in order; the tokens of a group are list items nested inside them.
 * Example: `await expect(trackerEntriesOf(bia)).toHaveText([/Kael/, /Goblin/])` */
export function trackerEntriesOf(page: Page): Locator {
  return page.getByRole('list', { name: 'Ordem de iniciativa' }).locator(':scope > li');
}

/** The tracker entry that names a token.
 * Example: `await expect(trackerEntryOf(caio, 'Kael')).toContainText('17')` */
export function trackerEntryOf(page: Page, name: string): Locator {
  return trackerEntriesOf(page).filter({ hasText: name });
}

/** "Rodada 1 · Vez de Kael", at the top of the room's panel.
 * Example: `await expect(turnLineOf(bia)).toHaveText('Rodada 1 · Vez de Kael')` */
export function turnLineOf(page: Page): Locator {
  return page.getByRole('region', { name: 'Abas da sala' }).getByLabel('Rodada e vez');
}

/** "Novo token" with a name, a side and, optionally, the player who runs it.
 * Example: `await createCombatToken(admin, 'Goblin', null, 'Inimigo')` */
export async function createCombatToken(
  admin: Page,
  name: string,
  controller: string | null,
  side: 'Aliado' | 'Inimigo' = 'Aliado',
): Promise<void> {
  await admin.getByRole('button', { name: 'Novo token' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Novo token' });
  await dialog.getByLabel('Nome').fill(name);
  await dialog.getByRole('radio', { name: side }).check();
  if (controller) await chooseController(dialog, controller);
  await dialog.getByRole('button', { name: 'Criar token' }).click();
  await expect(dialog).toBeHidden();
}
