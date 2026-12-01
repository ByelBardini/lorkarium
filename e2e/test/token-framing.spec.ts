import { expect, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { cellCenterOf } from './support/board-cells';
import { test } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import { createTableAndReadCode, enterFromTheList, showRoomTab } from './support/tables';
import { cardOf, openCard } from './support/token-cards';
import { openTokenSubmenu } from './support/token-menu';

// 180 × 320: a portrait, so the round border cuts its middle and the framing has room on both axes.
const PORTRAIT = fileURLToPath(new URL('./fixtures/library-portrait.png', import.meta.url));
const SQUARE = fileURLToPath(new URL('./fixtures/token.png', import.meta.url));
const PORTRAIT_SIZE = { width: 180, height: 320 };
// The disc of the round border is 0,84 of the token side (`ROUND_RADIUS_SHARE` 0,42).
const DISC = 0.84;

type FaceBox = Readonly<{ left: number; top: number; width: number; height: number }>;

// `faceStyleOf` of client/src/lib/token-framing.ts, written again from its rule: the image covers
// the token (short side = side) times the zoom, and the thumbnail is the disc, so it grows by
// 1/0,84; the point (x, y) of the image sits on the center.
function expectedFaceOf(x: number, y: number, zoom: number): FaceBox {
  const short = Math.min(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const width = (zoom * PORTRAIT_SIZE.width) / short / DISC;
  const height = (zoom * PORTRAIT_SIZE.height) / short / DISC;
  return {
    left: 100 * (0.5 - x * width),
    top: 100 * (0.5 - y * height),
    width: 100 * width,
    height: 100 * height,
  };
}

async function createKaelWithPortrait(admin: Page): Promise<void> {
  await admin.getByRole('button', { name: 'Novo token' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Novo token' });
  await dialog.getByLabel('Nome').fill('Kael');
  await dialog.getByLabel('Arquivo de imagem').setInputFiles(PORTRAIT);
  await expect(dialog.getByRole('img', { name: 'Imagem escolhida' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Criar token' }).click();
  await expect(dialog).toBeHidden();
  await showRoomTab(admin, 'Combate');
  await expect(kaelRowOf(admin)).toBeVisible();
}

// "Novo token" puts Kael at the center of the view, read from his card ("Coluna 11, linha 6" →
// (10, 5)).
async function kaelCellOf(admin: Page): Promise<readonly [number, number]> {
  await openCard(admin, 'Kael');
  const text = (await cardOf(admin, 'Kael').textContent()) ?? '';
  const match = /Coluna (\d+), linha (\d+)/.exec(text);
  if (!match) throw new Error(`the card of Kael shows no cell: ${text}`);
  return [Number(match[1]) - 1, Number(match[2]) - 1];
}

// A right click while the board is still settling (after an F5, a closing dialog) can land
// before the token is drawn: try again. Answers the menu's "Aparência ▸", where the image, the
// round border and the framing live.
async function openKaelLook(admin: Page): Promise<Locator> {
  const [col, row] = await kaelCellOf(admin);
  const menu = admin.getByRole('menu', { name: 'Ações de Kael' });
  await expect(async () => {
    const at = await cellCenterOf(admin, col, row);
    await admin.mouse.click(at.x, at.y, { button: 'right' });
    await expect(menu).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  return openTokenSubmenu(menu, ['Aparência']);
}

function roundItemOf(menu: Locator): Locator {
  return menu.getByRole('menuitemcheckbox', { name: 'Borda redonda' });
}

// The dialog is usable once react-easy-crop has the image ("Aplicar" waits for its first area).
async function framingDialogOf(admin: Page): Promise<Locator> {
  const dialog = admin.getByRole('dialog', { name: 'Enquadrar na borda redonda' });
  await expect(dialog.getByRole('button', { name: 'Aplicar borda redonda' })).toBeEnabled();
  return dialog;
}

function zoomTextOf(dialog: Locator): Locator {
  return dialog.getByRole('slider', { name: 'Zoom' });
}

function kaelRowOf(admin: Page): Locator {
  return admin.getByRole('list', { name: 'Na cena' }).getByRole('button', { name: /^Kael/ });
}

// The face of Kael in "Na cena" (tab "Combate"): the same framing as the disc on the board.
function kaelFaceOf(admin: Page): Locator {
  return kaelRowOf(admin).locator('img');
}

async function faceBoxOf(admin: Page): Promise<FaceBox> {
  await showRoomTab(admin, 'Combate');
  const face = kaelFaceOf(admin);
  await expect(face).toHaveAttribute('style', /width/);
  return face.evaluate((image) => {
    const style = (image as unknown as { style: Record<string, string> }).style;
    const read = (key: string): number => Number.parseFloat(style[key] ?? '');
    return { left: read('left'), top: read('top'), width: read('width'), height: read('height') };
  });
}

// Drags the image under the circle down, as a hand does: the top of the portrait comes in.
async function dragImageDown(admin: Page, dialog: Locator, by: number): Promise<void> {
  const box = await dialog.getByRole('img', { name: 'Imagem a recortar' }).boundingBox();
  if (!box) throw new Error('the image to frame has no box');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await admin.mouse.move(x, y);
  await admin.mouse.down();
  await admin.mouse.move(x, y + by, { steps: 8 });
  await admin.mouse.up();
}

function expectFaceNear(actual: FaceBox, expected: FaceBox): void {
  expect(actual.width).toBeCloseTo(expected.width, 0);
  expect(actual.height).toBeCloseTo(expected.height, 0);
  expect(actual.left).toBeCloseTo(expected.left, 0);
}

// The columns keep x and y with 4 decimals, so the face read after an F5 may move by 1e-4 of the
// image (0,03 % of the thumbnail) from the one confirmed live.
function expectSameFace(actual: FaceBox, expected: FaceBox): void {
  for (const key of ['left', 'top', 'width', 'height'] as const) {
    expect(actual[key], key).toBeCloseTo(expected[key], 1);
  }
}

test('round border: "Borda redonda" asks for the framing, Cancelar keeps it square, Aplicar keeps the zoom and the drag after an F5, a new image starts centered', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const name = `Mesa enquadramento ${Date.now()}`;
  const admin = await newPlayerPage();
  await signIn(admin, adminCredentials());
  await createTableAndReadCode(admin, name);
  await enterFromTheList(admin, name);
  await createKaelWithPortrait(admin);

  await test.step('Cancelar: the token stays square', async () => {
    await roundItemOf(await openKaelLook(admin)).click();
    const dialog = await framingDialogOf(admin);
    await expect(zoomTextOf(dialog)).toHaveAttribute('aria-valuetext', '1×');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    const menu = await openKaelLook(admin);
    await expect(roundItemOf(menu)).toHaveAttribute('aria-checked', 'false');
    await expect(menu.getByRole('menuitem', { name: 'Ajustar enquadramento…' })).toHaveCount(0);
    await admin.keyboard.press('Escape');
  });

  await test.step('Aplicar: zoom 1,2× and the top of the portrait, still there after an F5', async () => {
    await roundItemOf(await openKaelLook(admin)).click();
    const dialog = await framingDialogOf(admin);
    await admin.keyboard.press('+');
    await admin.keyboard.press('+');
    await expect(zoomTextOf(dialog)).toHaveAttribute('aria-valuetext', '1,2×');
    await dragImageDown(admin, dialog, 40);
    await dialog.getByRole('button', { name: 'Aplicar borda redonda' }).click();
    await expect(dialog).toBeHidden();

    const centered = expectedFaceOf(0.5, 0.5, 1.2);
    const applied = await faceBoxOf(admin);
    expectFaceNear(applied, centered);
    // Dragged down, the point on the center is higher in the portrait: its top comes down.
    expect(applied.top).toBeGreaterThan(centered.top + 5);

    await admin.reload();
    expectSameFace(await faceBoxOf(admin), applied);
    const menu = await openKaelLook(admin);
    await expect(roundItemOf(menu)).toHaveAttribute('aria-checked', 'true');
    await menu.getByRole('menuitem', { name: 'Ajustar enquadramento…' }).click();
    const again = await framingDialogOf(admin);
    await expect(zoomTextOf(again)).toHaveAttribute('aria-valuetext', '1,2×');
    await again.getByRole('button', { name: 'Cancelar' }).click();
    await expect(again).toBeHidden();
  });

  await test.step('a new image drops the framing: "Ajustar enquadramento…" opens at 1×', async () => {
    await (await openKaelLook(admin)).getByRole('menuitem', { name: 'Imagem…' }).click();
    const imageDialog = admin.getByRole('dialog', { name: 'Imagem de Kael' });
    const chosen = imageDialog.getByRole('img', { name: 'Imagem escolhida' });
    const portraitSrc = await chosen.getAttribute('src');
    await imageDialog.getByLabel('Arquivo de imagem').setInputFiles(SQUARE);
    // The picker shows the new asset once it is sent: "Salvar" before that keeps the portrait.
    await expect(chosen).not.toHaveAttribute('src', portraitSrc ?? '');
    await imageDialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(imageDialog).toBeHidden();

    const menu = await openKaelLook(admin);
    await expect(roundItemOf(menu)).toHaveAttribute('aria-checked', 'true');
    await menu.getByRole('menuitem', { name: 'Ajustar enquadramento…' }).click();
    const dialog = await framingDialogOf(admin);
    await expect(zoomTextOf(dialog)).toHaveAttribute('aria-valuetext', '1×');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(kaelFaceOf(admin)).not.toHaveAttribute('style', /width/);
  });
});
