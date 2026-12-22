import { expect, type Locator, type Page } from '@playwright/test';
import { cellCenterOf } from './board-cells';
import { meanChannelsAt } from './canvas-pixels';
import { boardOf } from './tables';

export type Cell = readonly [number, number];

/** The master's panel "Portais", there while the tool is on: the next pair or the pair picked.
 *
 *  Example: `await expect(portalPanelOf(bia)).toContainText('0 de 5 pares neste grid')` */
export function portalPanelOf(page: Page): Locator {
  return page.getByRole('region', { name: 'Portais', exact: true });
}

/** Turns on "Portais (O)" and clicks the cells of A and B: the pair is born 1 × 1, without a
 *  name, and picked in the panel.
 *
 *  Example: `await putPortalPair(bia, [7, 4], [12, 8])` */
export async function putPortalPair(master: Page, a: Cell, b: Cell): Promise<void> {
  await master.getByRole('button', { name: 'Portais (O)' }).click();
  const panel = portalPanelOf(master);
  await clickCell(master, a);
  await expect(panel).toContainText('Agora clique onde fica o portal B.');
  await clickCell(master, b);
  await expect(panel.getByLabel('Nome (opcional)')).toBeVisible();
}

/** Names the pair picked, one command on Enter: the question of who crosses shows the name.
 *
 *  Example: `await namePortalPair(bia, 'Escada da torre')` */
export async function namePortalPair(master: Page, name: string): Promise<void> {
  const field = portalPanelOf(master).getByLabel('Nome (opcional)');
  await field.fill(name);
  await field.press('Enter');
  await expect(field).toHaveValue(name);
}

/** Sets the width, in cells, of the A of the pair picked: it grows to the right. A size
 *  the server refuses goes back to the old one.
 *
 *  Example: `await widenPortalA(bia, 2)` */
export async function widenPortalA(master: Page, cells: number): Promise<void> {
  const field = portalPanelOf(master)
    .getByRole('group', { name: 'Portal A' })
    .getByLabel('Largura (casas)');
  await field.fill(String(cells));
  await field.press('Enter');
  await expect(field).toHaveValue(String(cells));
}

/** Right clicks a cell of a portal and picks an entry of "Ações do portal".
 *
 *  Example: `await choosePortalMenuItem(bia, [7, 4], 'Esconder dos jogadores')` */
export async function choosePortalMenuItem(master: Page, cell: Cell, item: string): Promise<void> {
  const at = await cellCenterOf(master, ...cell);
  await master.mouse.click(at.x, at.y, { button: 'right' });
  const menu = master.getByRole('menu', { name: 'Ações do portal' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: item, exact: true }).click();
  await expect(menu).toBeHidden();
}

/** The question for whoever stopped a token on a portal, whatever the pair is called. Found under
 *  an open menu too, which hides the rest of the page from the roles: without that, "no question"
 *  would pass with one on the screen.
 *
 *  Example: `await expect(crossingQuestionOf(caio)).toBeHidden()` */
export function crossingQuestionOf(page: Page): Locator {
  return page.getByRole('region', { name: /^Atravessar .+\?$/, includeHidden: true });
}

/** How violet (the color a pair is born with) the cell is on this screen: about 0 on the empty
 *  board. The canvas has no DOM, so this is how a player "sees" a portal.
 *
 *  Example: `await expect.poll(() => violetAt(caio, [12, 8])).toBeGreaterThan(PORTAL_VIOLET)` */
export async function violetAt(page: Page, cell: Cell): Promise<number> {
  const { r, g, b } = await meanChannelsAt(page, await cellCenterOf(page, ...cell), CELL_SAMPLE);
  return (r + b) / 2 - g;
}

/** Above it a cell has a violet portal; the empty board stays under it. */
export const PORTAL_VIOLET = 0.02;

// Screen px: most of a cell, so the ring and the veil count, not only the spiral at the center.
const CELL_SAMPLE = 48;

async function clickCell(page: Page, cell: Cell): Promise<void> {
  const at = await cellCenterOf(page, ...cell);
  await expect(boardOf(page)).toBeVisible();
  await page.mouse.click(at.x, at.y);
}
