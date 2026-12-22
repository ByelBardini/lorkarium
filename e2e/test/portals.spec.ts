import { type BrowserContextOptions, expect, type Page } from '@playwright/test';
import { cellCenterOf, dragBetweenCells } from './support/board-cells';
import { BIA, CAIO } from './support/dev-players';
import { setPlanOf } from './support/plans';
import { test, WIDE_ROOM } from './support/player-pages';
import {
  type Cell,
  choosePortalMenuItem,
  crossingQuestionOf,
  namePortalPair,
  PORTAL_VIOLET,
  portalPanelOf,
  putPortalPair,
  violetAt,
  widenPortalA,
} from './support/portals';
import { adminCredentials, signIn } from './support/sign-in';
import { createTableAndReadCode, enterFromTheList, joinByCodeAndEnter } from './support/tables';
import { cardOf, createTokenFor, openCard } from './support/token-cards';
import { chooseTokenMenuItem, openTokenMenuAt } from './support/token-menu';

type NewPlayerPage = (options?: BrowserContextOptions) => Promise<Page>;
type PortalTable = Readonly<{ bia: Page; caio: Page }>;

// Every new token lands at the center of the framed view.
const BIRTH: Cell = [10, 6];
// A takes two cells, (7, 4) and (8, 4); B only one.
const A: Cell = [7, 4];
const SECOND_CELL_OF_A: Cell = [8, 4];
const B: Cell = [12, 8];
const TABLE_PREFIX = 'Mesa dos portais';
const QUESTION = 'Atravessar Escada da torre?';

// Three pages drawing PixiJS without a GPU, as slow as the layers spec on the CI runner.
test.describe.configure({ timeout: 240_000 });

// Bia's table on the Narrador, the first plan with portals, with Caio as a player who controls Lyra.
async function openPortalTable(newPlayerPage: NewPlayerPage): Promise<PortalTable> {
  const admin = await newPlayerPage();
  await signIn(admin, adminCredentials());
  await setPlanOf(admin, 'bia', 'narrador');
  const name = `${TABLE_PREFIX} ${Date.now()}`;
  const bia = await newPlayerPage(WIDE_ROOM);
  const caio = await newPlayerPage(WIDE_ROOM);
  await signIn(bia, BIA);
  const code = await createTableAndReadCode(bia, name);
  await signIn(caio, CAIO);
  await joinByCodeAndEnter(caio, code, bia);
  await enterFromTheList(bia, name);
  await createTokenFor(bia, 'Lyra', 'Caio');
  await openCard(caio, 'Lyra');
  return { bia, caio };
}

async function deletePortalTablesOf(owner: Page): Promise<void> {
  const list = await owner.request.get('/api/campaigns');
  expect(list.status(), 'GET /api/campaigns').toBe(200);
  const body = (await list.json()) as { campaigns: { id: string; name: string }[] };
  for (const { id, name } of body.campaigns.filter((table) =>
    table.name.startsWith(TABLE_PREFIX),
  )) {
    const gone = await owner.request.delete(`/api/campaigns/${id}`);
    expect(gone.status(), `delete ${name}`).toBe(204);
  }
}

async function linkTowerStairs(bia: Page): Promise<void> {
  await putPortalPair(bia, A, B);
  await namePortalPair(bia, 'Escada da torre');
  await widenPortalA(bia, 2);
}

async function expectLyraAt(page: Page, [col, row]: Cell): Promise<void> {
  await openCard(page, 'Lyra');
  await expect(cardOf(page, 'Lyra')).toContainText(`Coluna ${col + 1}, linha ${row + 1}`);
}

async function expectPortalSeen(page: Page, cell: Cell): Promise<void> {
  await expect.poll(() => violetAt(page, cell)).toBeGreaterThan(PORTAL_VIOLET);
}

async function expectNoPortalSeen(page: Page, cell: Cell): Promise<void> {
  await expect.poll(() => violetAt(page, cell)).toBeLessThan(PORTAL_VIOLET / 2);
}

// Even when a test fails or times out: the Narrador takes three tables, so the ones left behind
// would lock "Nova mesa" for the next test, and the other specs count on Bia's seeded plan.
test.afterEach(async ({ newPlayerPage }) => {
  const bia = await newPlayerPage();
  await signIn(bia, BIA);
  await deletePortalTablesOf(bia);
  const admin = await newPlayerPage();
  await signIn(admin, adminCredentials());
  await setPlanOf(admin, 'bia', 'amigo_do_dono');
});

test('portals: Bia links a pair, Caio stops Lyra on the second cell of A, crosses to B and comes back by the token menu', async ({
  newPlayerPage,
}) => {
  const { bia, caio } = await openPortalTable(newPlayerPage);
  await expectNoPortalSeen(caio, A);
  await expectNoPortalSeen(caio, SECOND_CELL_OF_A);
  await expectNoPortalSeen(caio, B);

  await linkTowerStairs(bia);
  await expectPortalSeen(caio, A);
  await expectPortalSeen(caio, SECOND_CELL_OF_A);
  await expectPortalSeen(caio, B);

  await dragBetweenCells(caio, BIRTH, SECOND_CELL_OF_A);
  const question = caio.getByRole('region', { name: QUESTION });
  await expect(question).toBeVisible();
  await expectLyraAt(bia, SECOND_CELL_OF_A);
  await expect(crossingQuestionOf(bia)).toBeHidden();
  await question.getByRole('button', { name: 'Atravessar', exact: true }).click();
  await expectLyraAt(caio, B);
  await expectLyraAt(bia, B);
  // Arriving is not entering: no question sends Lyra straight back.
  await expect(crossingQuestionOf(caio)).toBeHidden();

  await chooseTokenMenuItem(caio, await cellCenterOf(caio, ...B), 'Lyra', ['Atravessar portal']);
  // The center of the 2 × 1 falls in its second cell.
  await expectLyraAt(caio, SECOND_CELL_OF_A);
  await expectLyraAt(bia, SECOND_CELL_OF_A);
  await expect(crossingQuestionOf(caio)).toBeHidden();
});

test('portals: "Ficar" leaves Lyra on the portal and takes the question off', async ({
  newPlayerPage,
}) => {
  const { bia, caio } = await openPortalTable(newPlayerPage);
  await linkTowerStairs(bia);
  await expectPortalSeen(caio, SECOND_CELL_OF_A);

  await dragBetweenCells(caio, BIRTH, SECOND_CELL_OF_A);
  const question = caio.getByRole('region', { name: QUESTION });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Ficar', exact: true }).click();
  await expect(question).toBeHidden();
  await expectLyraAt(caio, SECOND_CELL_OF_A);
  await expectLyraAt(bia, SECOND_CELL_OF_A);

  // A step inside the same portal is not a new entry.
  await dragBetweenCells(caio, SECOND_CELL_OF_A, A);
  await expectLyraAt(bia, A);
  const menu = await openTokenMenuAt(caio, await cellCenterOf(caio, ...A), 'Lyra');
  await expect(menu.getByRole('menuitem', { name: 'Atravessar portal' })).toBeVisible();
  await expect(crossingQuestionOf(caio)).toBeHidden();
});

test('portals: the pair Bia hides leaves the screen of Caio and asks nothing, until it is shown again', async ({
  newPlayerPage,
}) => {
  const { bia, caio } = await openPortalTable(newPlayerPage);
  await linkTowerStairs(bia);
  await expectPortalSeen(caio, B);

  await choosePortalMenuItem(bia, A, 'Esconder dos jogadores');
  await expect(
    portalPanelOf(bia).getByRole('switch', { name: 'Escondido dos jogadores' }),
  ).toBeChecked();
  await expectNoPortalSeen(caio, A);
  await expectNoPortalSeen(caio, SECOND_CELL_OF_A);
  await expectNoPortalSeen(caio, B);

  await dragBetweenCells(caio, BIRTH, SECOND_CELL_OF_A);
  await expectLyraAt(bia, SECOND_CELL_OF_A);
  const menu = await openTokenMenuAt(caio, await cellCenterOf(caio, ...SECOND_CELL_OF_A), 'Lyra');
  await expect(menu.getByRole('menuitem').first()).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Atravessar portal' })).toHaveCount(0);
  await expect(crossingQuestionOf(caio)).toBeHidden();
  await caio.keyboard.press('Escape');

  // The same stop asks once the pair is back: the silence above was the hiding.
  await dragBetweenCells(caio, SECOND_CELL_OF_A, BIRTH);
  await expectLyraAt(bia, BIRTH);
  await choosePortalMenuItem(bia, A, 'Mostrar aos jogadores');
  await expectPortalSeen(caio, SECOND_CELL_OF_A);
  await dragBetweenCells(caio, BIRTH, SECOND_CELL_OF_A);
  await expect(caio.getByRole('region', { name: QUESTION })).toBeVisible();
});
