import { expect, type Locator, type Page } from '@playwright/test';
import { cellCenterOf, dragBetweenCells } from './support/board-cells';
import { meanChannelsAt, meanChannelsIn, type Channels } from './support/canvas-pixels';
import { BIA } from './support/dev-players';
import { test, WIDE_ROOM } from './support/player-pages';
import { adminCredentials, signIn } from './support/sign-in';
import {
  createTableAndReadCode,
  enterFromTheList,
  joinByCodeAndEnter,
  showRoomTab,
} from './support/tables';
import { cardOf, chooseController, openCard } from './support/token-cards';
import { setVisionDark } from './support/scene-vision';

// The stage, above Lyra (10, 6), who sees 3 cells: an ember square around (10, 1), a grate on
// x = 8.5 and a wall on x = 12.5, both from y = 0.5 to 3.5. From (10, 6) none is in sight; from
// (10, 3) all three are. Left of column 13: the side panel covers the right of the board.
const HOME: readonly [number, number] = [10, 6];
const LOOKOUT: readonly [number, number] = [10, 3];
const SQUARE_CELL: readonly [number, number] = [10, 1];
const GRATE_COL = 8;
const WALL_COL = 12;
const LINE_ROW = 1;

const DARK = 0.02;
// The ember fill over the dark floor: ~0.19 in sight, ~0.05 explored (a quarter of the light).
const DIMMED = 0.1;
// Ember is ~0.1 red over blue in sight.
const COLORED = 0.06;
// The player's grate line (thin, dashed, translucent) over the floor beside it: ~0.03 in sight,
// ~0.07 explored. A player gets no wall line (it reads as the edge of the fog): ~0.01 at most.
const LINE_SHOWN = 0.02;
// Drawings keep their tone in the explored with either look (the gray only washes the floor and
// the background, below the token layer — a decision, not a gap): ~0.035 red over blue, a quarter
// lit. The "Névoa leve" ember reads ~0.06 luminance.
const TINTED = 0.02;
const LIGHT_DIMMED = 0.08;
// Bare floor seen from the lookout and not from home: explored, with no drawing over it. The
// floor (0x15181d) leans blue: ~2/255 blue over red at a quarter light with the "Névoa leve";
// the explored gray is ~0/255 (`ExploredWash`), ~1/255 with the old `saturation` blend.
const FLOOR_CELL: readonly [number, number] = [9, 3];
const FLOOR_GRAY = 0.006;

function luminanceOf({ r, g, b }: Channels): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function squareChannels(page: Page): Promise<Channels> {
  return meanChannelsAt(page, await cellCenterOf(page, SQUARE_CELL[0], SQUARE_CELL[1]));
}

async function squareLuminance(page: Page): Promise<number> {
  return luminanceOf(await squareChannels(page));
}

async function squareRedOverBlue(page: Page): Promise<number> {
  const { r, b } = await squareChannels(page);
  return r - b;
}

async function floorBlueOverRed(page: Page): Promise<number> {
  const { r, b } = await meanChannelsAt(
    page,
    await cellCenterOf(page, FLOOR_CELL[0], FLOOR_CELL[1]),
  );
  return b - r;
}

// A 4 px strip one cell tall, centered on the line drawn through the centers of that column.
async function lineStripLuminance(page: Page, col: number, offsetCells = 0): Promise<number> {
  const center = await cellCenterOf(page, col, LINE_ROW);
  const next = await cellCenterOf(page, col, LINE_ROW + 1);
  const cell = next.y - center.y;
  const x = center.x + offsetCells * cell;
  const clip = { x: x - 2, y: center.y - cell / 2, width: 4, height: cell };
  return luminanceOf(await meanChannelsIn(page, clip));
}

// The line shows over the floor beside it, a quarter cell to the right, in the same light. Half a
// cell is the grid's own line: with the half-cell fade the floor there is fully lit in sight, and
// the gold grid line reads as bright as the grate.
async function lineContrast(page: Page, col: number): Promise<number> {
  return (await lineStripLuminance(page, col)) - (await lineStripLuminance(page, col, 0.25));
}

async function openSceneVisionTab(admin: Page): Promise<Locator> {
  await admin.getByRole('button', { name: 'Configurar cena' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Configurar cena' });
  await dialog.getByRole('tab', { name: 'Visão' }).click();
  return dialog;
}

async function setMemory(admin: Page, on: boolean): Promise<void> {
  const dialog = await openSceneVisionTab(admin);
  const memory = dialog.getByRole('switch', { name: 'Lembrar o que foi visto' });
  await memory.click();
  await expect(memory).toBeChecked({ checked: on });
  await dialog.getByRole('button', { name: 'Salvar cena' }).click();
  await expect(dialog).toBeHidden();
}

async function openEraseDialog(admin: Page): Promise<Locator> {
  const scene = await openSceneVisionTab(admin);
  await scene.getByRole('button', { name: 'Apagar o que foi visto…' }).click();
  return admin.getByRole('alertdialog', { name: 'Apagar o que foi visto?' });
}

async function closeSceneDialog(admin: Page): Promise<void> {
  const scene = admin.getByRole('dialog', { name: 'Configurar cena' });
  await scene.getByRole('button', { name: 'Cancelar' }).click();
  await expect(scene).toBeHidden();
}

// The master's list of explorers comes from the server's `fog:explored`: Bia is saved there.
async function expectBiaSaved(admin: Page): Promise<void> {
  const erase = await openEraseDialog(admin);
  await expect(erase.getByRole('combobox', { name: 'De quem' })).toHaveText('Todos os jogadores');
  await erase.getByRole('button', { name: 'Cancelar' }).click();
  await expect(erase).toBeHidden();
  await closeSceneDialog(admin);
}

async function eraseEveryone(admin: Page): Promise<void> {
  const erase = await openEraseDialog(admin);
  await erase.getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(erase).toBeHidden();
  await closeSceneDialog(admin);
}

async function createLyraForBia(admin: Page): Promise<void> {
  await admin.getByRole('button', { name: 'Novo token' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Novo token' });
  await dialog.getByLabel('Nome').fill('Lyra');
  await chooseController(dialog, 'Bia');
  await dialog.getByRole('tab', { name: 'Visão e luz' }).click();
  const vision = dialog.getByRole('group', { name: 'Enxerga no escuro' });
  await vision.getByLabel('Plena até (m)').fill('4.5');
  await vision.getByLabel('Penumbra até (m)').fill('4.5');
  await dialog.getByRole('button', { name: 'Criar token' }).click();
  await expect(dialog).toBeHidden();
}

// Past column 4: the style panels float over the first columns and would take the press.
async function drawEmberSquare(admin: Page): Promise<void> {
  await admin.getByRole('button', { name: 'Desenhar (B)' }).click();
  const panel = admin.getByRole('region', { name: 'Estilo do desenho' });
  await panel.getByRole('radio', { name: 'Quadrado' }).click();
  await panel
    .getByRole('radiogroup', { name: 'Preenchimento' })
    .getByRole('radio', { name: 'Brasa' })
    .click();
  await dragBetweenCells(admin, [9, 0], [11, 2]);
}

async function drawLine(admin: Page, kind: 'Parede' | 'Grade', col: number): Promise<void> {
  await admin.getByRole('button', { name: 'Paredes (P)' }).click();
  const panel = admin.getByRole('region', { name: 'Estilo da parede' });
  await panel.getByRole('radio', { name: kind, exact: true }).click();
  await dragBetweenCells(admin, [col, 0], [col, 3]);
}

async function walkLyra(
  bia: Page,
  from: readonly [number, number],
  to: readonly [number, number],
): Promise<void> {
  await dragBetweenCells(bia, from, to);
  await openCard(bia, 'Lyra');
  await expect(cardOf(bia, 'Lyra')).toContainText(`Coluna ${to[0] + 1}, linha ${to[1] + 1}`);
}

async function expectUnknown(bia: Page): Promise<void> {
  await expect.poll(() => squareLuminance(bia)).toBeLessThan(DARK);
  await expect.poll(() => lineStripLuminance(bia, GRATE_COL)).toBeLessThan(DARK);
  await expect.poll(() => lineStripLuminance(bia, WALL_COL)).toBeLessThan(DARK);
}

// Dark but not black, a gray floor under the ember that keeps its tone, the grate's line drawn
// over it and no wall line.
async function expectExplored(bia: Page): Promise<void> {
  await expect.poll(() => squareLuminance(bia)).toBeGreaterThan(DARK);
  await expect.poll(() => squareLuminance(bia)).toBeLessThan(DIMMED);
  await expect.poll(() => floorBlueOverRed(bia)).toBeLessThan(FLOOR_GRAY);
  await expect.poll(() => squareRedOverBlue(bia)).toBeGreaterThan(TINTED);
  await expect.poll(() => lineContrast(bia, GRATE_COL)).toBeGreaterThan(LINE_SHOWN);
  await expect.poll(() => lineContrast(bia, WALL_COL)).toBeLessThan(LINE_SHOWN);
}

async function openTheStage(admin: Page, bia: Page): Promise<void> {
  const table = `Mesa da névoa explorada ${Date.now()}`;
  await signIn(admin, adminCredentials());
  const code = await createTableAndReadCode(admin, table);
  await signIn(bia, BIA);
  await joinByCodeAndEnter(bia, code, admin);
  await enterFromTheList(admin, table);
  await setVisionDark(admin, { remember: true });
  await createLyraForBia(admin);
  await drawEmberSquare(admin);
  await drawLine(admin, 'Grade', GRATE_COL);
  await drawLine(admin, 'Parede', WALL_COL);
  await admin.getByRole('button', { name: 'Selecionar (V)' }).click();
  await showRoomTab(bia, 'Combate');
}

// The side panel takes part of the board: "Combate" is the width `cellCenterOf` frames with.
async function reloadBia(bia: Page): Promise<void> {
  await bia.reload();
  await showRoomTab(bia, 'Combate');
}

// Lyra goes to the lookout, where the square shows bright and in color, and comes back home.
async function lookAndComeBack(bia: Page): Promise<void> {
  await walkLyra(bia, HOME, LOOKOUT);
  await expect.poll(() => squareLuminance(bia)).toBeGreaterThan(DIMMED);
  await expect.poll(() => squareRedOverBlue(bia)).toBeGreaterThan(COLORED);
  await expect.poll(() => lineContrast(bia, GRATE_COL)).toBeGreaterThan(LINE_SHOWN);
  await walkLyra(bia, LOOKOUT, HOME);
}

function fogLookButton(bia: Page): Locator {
  return bia
    .getByRole('toolbar', { name: 'Ferramentas do tabuleiro' })
    .getByRole('button', { name: 'Névoa leve' });
}

// The pretty look: the floor washed gray, the drawing over it still in its tone.
async function expectWashedExplored(bia: Page): Promise<void> {
  await expect.poll(() => squareLuminance(bia)).toBeGreaterThan(DARK);
  await expect.poll(() => floorBlueOverRed(bia)).toBeLessThan(FLOOR_GRAY);
  await expect.poll(() => squareRedOverBlue(bia)).toBeGreaterThan(TINTED);
}

async function expectTintedExplored(bia: Page): Promise<void> {
  await expect.poll(() => squareRedOverBlue(bia)).toBeGreaterThan(TINTED);
  await expect.poll(() => floorBlueOverRed(bia)).toBeGreaterThan(FLOOR_GRAY);
  await expect.poll(() => squareLuminance(bia)).toBeGreaterThan(DARK);
  await expect.poll(() => squareLuminance(bia)).toBeLessThan(LIGHT_DIMMED);
}

// Every PixiJS renderer calls this global on init (Pixi's own devtools hook, also in the build).
async function watchPixiRenderers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: unknown[] = [];
    Object.assign(globalThis, {
      __lorkariumPixiRenderers: seen,
      __PIXI_RENDERER_INIT__: (renderer: unknown) => seen.push(renderer),
    });
  });
}

// `useBackBuffer` of each live WebGL renderer (a destroyed one has no `backBuffer`).
async function backBufferSwitchesOf(page: Page): Promise<boolean[]> {
  return page.evaluate(() => {
    type Seen = { backBuffer?: { useBackBuffer: boolean } | null };
    const seen = (globalThis as { __lorkariumPixiRenderers?: Seen[] }).__lorkariumPixiRenderers;
    return (seen ?? []).flatMap((r) => (r.backBuffer ? [r.backBuffer.useBackBuffer] : []));
  });
}

// What PixiJS logs when a shader fails to compile or link.
function collectShaderErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && /shader|program|glsl/i.test(text)) errors.push(text);
  });
  return errors;
}

test('explored fog: the colorless gray is an ordinary draw, without the WebGL back buffer or a shader error', async ({
  newPlayerPage,
}) => {
  test.setTimeout(180_000);
  const admin = await newPlayerPage(WIDE_ROOM);
  const bia = await newPlayerPage(WIDE_ROOM);
  await watchPixiRenderers(bia);
  const shaderErrors = collectShaderErrors(bia);
  await openTheStage(admin, bia);
  await lookAndComeBack(bia);
  // The memory is on screen and washed: the explored floor is gray.
  await expect.poll(() => floorBlueOverRed(bia)).toBeLessThan(FLOOR_GRAY);

  const switches = await backBufferSwitchesOf(bia);
  expect(switches.length).toBeGreaterThan(0);
  expect(switches).not.toContain(true);
  expect(shaderErrors).toEqual([]);
});

test('light fog: the explored keeps the ember tone while dark, the choice survives F5, and turning it off washes the floor gray again', async ({
  newPlayerPage,
}) => {
  test.setTimeout(240_000);
  const admin = await newPlayerPage(WIDE_ROOM);
  const bia = await newPlayerPage(WIDE_ROOM);
  await openTheStage(admin, bia);
  await lookAndComeBack(bia);
  await expectWashedExplored(bia);

  const lightFog = fogLookButton(bia);
  await expect(lightFog).toHaveAttribute('aria-pressed', 'false');
  await lightFog.click();
  await expect(lightFog).toHaveAttribute('aria-pressed', 'true');
  await expectTintedExplored(bia);
  await test
    .info()
    .attach('névoa leve', { body: await bia.screenshot(), contentType: 'image/png' });

  // The choice is per browser (localStorage): F5 keeps it, and the tone with it.
  await reloadBia(bia);
  await expect(fogLookButton(bia)).toHaveAttribute('aria-pressed', 'true');
  await expectTintedExplored(bia);

  await fogLookButton(bia).click();
  await expect(fogLookButton(bia)).toHaveAttribute('aria-pressed', 'false');
  await expectWashedExplored(bia);
});

test('explored fog: what Bia saw stays dark on a gray floor with the grate line after F5, the master erases it, and with the memory off nothing is kept', async ({
  newPlayerPage,
}) => {
  test.setTimeout(240_000);
  const admin = await newPlayerPage(WIDE_ROOM);
  const bia = await newPlayerPage(WIDE_ROOM);
  await openTheStage(admin, bia);

  // Out of sight and never seen: black, and no line gives the grate or the wall away.
  await expectUnknown(bia);

  await lookAndComeBack(bia);
  await expectExplored(bia);
  await test.info().attach('explorado', { body: await bia.screenshot(), contentType: 'image/png' });

  // Saved on the server, it comes back with the snapshot after F5.
  await expectBiaSaved(admin);
  await reloadBia(bia);
  await expectExplored(bia);

  // "Todos os jogadores": Bia's screen goes back to black live, and after F5 too.
  await eraseEveryone(admin);
  await expectUnknown(bia);
  await reloadBia(bia);
  await expectUnknown(bia);

  // With "Lembrar o que foi visto" off, the same walk leaves nothing: not on the screen and not
  // on the server, as turning it back on and an F5 show. (Bia's view from home is explored again
  // since the erase: she is online and sees it now. The square is not in it.)
  await setMemory(admin, false);
  await lookAndComeBack(bia);
  await expectUnknown(bia);
  // Past the ~1 s batch of `fog:explore`: a send would have been saved by now.
  await bia.waitForTimeout(1500);
  await setMemory(admin, true);
  await reloadBia(bia);
  await expectUnknown(bia);
});
