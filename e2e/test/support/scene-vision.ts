import { expect, type Page } from '@playwright/test';

/** Puts the scene in "Escuro" through "Configurar cena". "Lembrar o que foi visto" comes on by
 *  default; the specs of what is seen now turn it off (`remember: false`), so a cell seen before
 *  stays black instead of explored gray, and their dark thresholds still mean "out of sight".
 *
 *  Example: `await setVisionDark(admin, { remember: false })` */
export async function setVisionDark(
  master: Page,
  { remember }: Readonly<{ remember: boolean }>,
): Promise<void> {
  await master.getByRole('button', { name: 'Configurar cena' }).click();
  const dialog = master.getByRole('dialog', { name: 'Configurar cena' });
  await dialog.getByRole('tab', { name: 'Visão' }).click();
  await dialog
    .getByRole('radiogroup', { name: 'Visão dos tokens' })
    .getByRole('radio', { name: 'Escuro' })
    .click();
  const memory = dialog.getByRole('switch', { name: 'Lembrar o que foi visto' });
  await expect(memory).toBeChecked();
  if (!remember) await memory.click();
  await expect(memory).toBeChecked({ checked: remember });
  await dialog.getByRole('button', { name: 'Salvar cena' }).click();
  await expect(dialog).toBeHidden();
}
