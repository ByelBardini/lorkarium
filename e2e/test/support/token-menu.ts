import { expect, type Locator, type Page } from '@playwright/test';

/** A point on the page (the center of a cell, from `cellCenterOf`). */
export type PagePoint = Readonly<{ x: number; y: number }>;

/** The role of the item the path ends on: a plain item, a check ("Morto", "Patrulhando") or a
 *  radio ("Fundo", a form, "Quem vê a ficha"). */
export type TokenMenuItemRole = 'menuitem' | 'menuitemcheckbox' | 'menuitemradio';

/** The right click on `at`: the token's "Ações de <token>" menu, visible.
 *
 *  Example: `const menu = await openTokenMenuAt(admin, await cellCenterOf(admin, 6, 8), 'Zed')` */
export async function openTokenMenuAt(page: Page, at: PagePoint, token: string): Promise<Locator> {
  await page.mouse.click(at.x, at.y, { button: 'right' });
  const menu = tokenMenuOf(page, token);
  await expect(menu).toBeVisible();
  return menu;
}

/** The "Ações de <token>" menu, open or not: the right click opens it, and so does a finger held
 *  still on the token.
 *
 *  Example: `await touch.hold(zedAt, 600); await expect(tokenMenuOf(phone, 'Zed')).toBeVisible()` */
export function tokenMenuOf(page: Page, token: string): Locator {
  return page.getByRole('menu', { name: `Ações de ${token}` });
}

/** Opens each group of `groups` in turn from `menu` (the trigger is a `menuitem` with
 *  `aria-haspopup`, the submenu a `menu` named after it) and answers the last one opened.
 *
 *  Example: `const look = await openTokenSubmenu(menu, ['Aparência'])` */
export async function openTokenSubmenu(menu: Locator, groups: readonly string[]): Promise<Locator> {
  let current = menu;
  for (const group of groups) {
    await current
      .getByRole('menuitem', { name: group, exact: true })
      .and(current.locator('[aria-haspopup="menu"]'))
      .click();
    current = menu.page().getByRole('menu', { name: group, exact: true });
    await expect(current).toBeVisible();
  }
  return current;
}

/** Right clicks the token at `at` and walks `path` through the submenus: every name but the last
 *  opens a group, the last is clicked as a `role` item (a string is matched exactly; a RegExp
 *  for an item whose name carries more, as a form's "Thoren" with its shortcut "1").
 *
 *  Example: `await chooseTokenMenuItem(admin, zedAt, 'Zed', ['Camada', 'Fundo'], 'menuitemradio')` */
export async function chooseTokenMenuItem(
  page: Page,
  at: PagePoint,
  token: string,
  path: readonly [...string[], string | RegExp],
  role: TokenMenuItemRole = 'menuitem',
): Promise<void> {
  const item = path.at(-1);
  if (item === undefined) throw new Error(`the token menu path is empty: ${JSON.stringify(path)}`);
  const groups = path.slice(0, -1).filter((step): step is string => typeof step === 'string');
  const menu = await openTokenMenuAt(page, at, token);
  const group = await openTokenSubmenu(menu, groups);
  await group.getByRole(role, { name: item, exact: true }).click();
}
