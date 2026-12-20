import { PLAN_LIMITS } from '@lorkarium/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { VHARN } from '../../support/campaigns-api-fake';
import { ATO_1, libraryScene, masterLibrary, playerLibrary } from '../../support/library-fixtures';
import { openLibrary, type LibraryRoomOptions } from '../../support/library-harness';
import { menuItemNames, openTreeMenu, treeItem } from '../../support/library-tree';
import { lkmapFile, lkmapText } from '../../support/lorkarium-map-fixtures';

const ITEM = 'Importar mapa do Daidalos…';
const DIALOG = 'Importar mapa do Daidalos';
const CREATED = libraryScene(
  {
    id: '7a7a7a7a-1a1a-4b2b-8c3c-000000000001',
    name: 'Cripta do Rei Afogado',
    widthCells: 12,
    heightCells: 8,
  },
  { folderId: ATO_1.id },
);

describe('importing a Daidalos map', () => {
  let deps: TestDependencies;

  beforeEach(() => {
    deps = testDependencies();
    deps.libraryApi.answer('importScene', { ok: true, value: CREATED });
  });

  async function openAto1Menu(options?: LibraryRoomOptions) {
    await openLibrary(deps, options);
    return openTreeMenu(treeItem('Ato 1'));
  }

  async function pick(file: File = lkmapFile()) {
    const menu = await openAto1Menu();
    await userEvent.click(within(menu).getByRole('menuitem', { name: ITEM }));
    await userEvent.upload(screen.getByLabelText('Arquivo de mapa do Daidalos'), file);
  }

  async function dialog() {
    return screen.findByRole('dialog', { name: DIALOG });
  }

  it('offers the item to the master on a folder', async () => {
    expect(menuItemNames(await openAto1Menu())).toContain(ITEM);
  });

  it('offers nothing of it to a player', async () => {
    deps.libraryApi.answer('list', { ok: true, value: playerLibrary() });

    await openLibrary(deps, { role: 'player' });

    expect(screen.queryByLabelText('Arquivo de mapa do Daidalos')).toBeNull();
  });

  it('is off below Lenda, with "Disponível no plano Lenda", and opens no picker', async () => {
    const menu = await openAto1Menu({ limits: PLAN_LIMITS.narrador });
    const item = within(menu).getByRole('menuitem', { name: ITEM });
    let picked = 0;
    screen.getByLabelText('Arquivo de mapa do Daidalos').addEventListener('click', () => picked++);

    await userEvent.click(item);

    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription('Disponível no plano Lenda');
    expect(picked).toBe(0);
  });

  it('a bad file shows the alert and no dialog', async () => {
    await pick(lkmapFile('oi'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este arquivo não é um mapa do Daidalos (.lkmap).',
    );
    expect(screen.queryByRole('dialog', { name: DIALOG })).toBeNull();
  });

  it('a newer file asks to update the Lorkarium', async () => {
    await pick(lkmapFile(lkmapText({ formatVersion: 2 })));

    expect(await screen.findByRole('alert')).toHaveTextContent('versão mais nova do Daidalos');
  });

  it('a good file shows the name, the destination and what comes in it', async () => {
    await pick();

    const opened = await dialog();
    expect(within(opened).getByLabelText('Nome do grid')).toHaveValue('Cripta do Rei Afogado');
    expect(opened).toHaveAccessibleDescription('Cria um grid novo e privado na pasta “Ato 1”.');
    const lines = within(within(opened).getByRole('list', { name: 'O que vem no arquivo' }))
      .getAllByRole('listitem')
      .map((line) => line.textContent);
    expect(lines).toEqual([
      '12 × 8 casas, com o fundo',
      '1 parede, 1 porta e 1 janela',
      '1 luz',
      'Nenhum token',
      'Visão: Escuro',
    ]);
  });

  it('cuts a long name at 60 characters', async () => {
    await pick(lkmapFile(lkmapText({ name: 'a'.repeat(80) })));

    expect(within(await dialog()).getByLabelText('Nome do grid')).toHaveValue('a'.repeat(60));
  });

  it('sends the background and then the map, closes and picks the new grid', async () => {
    await pick();
    deps.libraryApi.answer('list', {
      ok: true,
      value: masterLibrary({ scenes: [...masterLibrary().scenes, CREATED] }),
    });

    await userEvent.click(within(await dialog()).getByRole('button', { name: 'Importar' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: DIALOG })).toBeNull());
    expect(deps.assets.sent).toMatchObject([
      { kind: 'upload', campaignId: VHARN.id, purpose: 'background' },
    ]);
    const [sent] = deps.assets.sent;
    expect(sent?.kind === 'upload' && sent.file.type).toBe('image/webp');
    const [call] = deps.libraryApi.calls.filter(({ method }) => method === 'importScene');
    expect(call?.args[1]).toMatchObject({
      name: 'Cripta do Rei Afogado',
      folderId: ATO_1.id,
      backgroundAssetId: expect.any(String),
      vision: 'dark',
    });
    await waitFor(() =>
      expect(treeItem('Cripta do Rei Afogado')).toHaveAttribute('aria-selected', 'true'),
    );
  });

  it('counts the tokens, sends each used image once and imports them with the asset ids', async () => {
    const image = { type: 'image/webp', data: 'UklGRh4AAABXRUJQ' };
    const table = { name: 'Mesa', col: 1, row: 2, width: 1, height: 1, image: 1 };
    await pick(
      lkmapFile(lkmapText({ tokenImages: [image, image], tokens: [table, { ...table, col: 3 }] })),
    );
    expect(within(await dialog()).getByText('2 tokens')).toBeInTheDocument();

    await userEvent.click(within(await dialog()).getByRole('button', { name: 'Importar' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: DIALOG })).toBeNull());
    expect(deps.assets.sent).toMatchObject([{ purpose: 'background' }, { purpose: 'token' }]);
    const [call] = deps.libraryApi.calls.filter(({ method }) => method === 'importScene');
    const { tokens } = call?.args[1] as { tokens: { imageAssetId: string; col: number }[] };
    expect(tokens.map(({ col }) => col)).toEqual([1, 3]);
    expect(tokens[0]?.imageAssetId).toBe(tokens[1]?.imageAssetId);
    expect(tokens[0]).not.toHaveProperty('image');
  });

  it('keeps the button off under "Importando…"', async () => {
    deps.assets.hold();
    await pick();

    await userEvent.click(within(await dialog()).getByRole('button', { name: 'Importar' }));

    expect(screen.getByRole('button', { name: 'Importando…' })).toBeDisabled();
    expect(deps.libraryApi.calls.filter(({ method }) => method === 'importScene')).toEqual([]);
    deps.assets.release();
  });

  it('a refused image stays in the dialog and creates nothing', async () => {
    deps.assets.answerWith({ ok: false, failure: { kind: 'too_large' } });
    await pick();

    await userEvent.click(within(await dialog()).getByRole('button', { name: 'Importar' }));

    expect(await within(await dialog()).findByRole('alert')).toBeInTheDocument();
    expect(deps.libraryApi.calls.filter(({ method }) => method === 'importScene')).toEqual([]);
  });

  it('a refusal of the server stays in the dialog', async () => {
    const planLimit = { resource: 'scenes', limit: 500, plan: 'lenda' } as const;
    deps.libraryApi.answer('importScene', {
      ok: false,
      failure: { kind: 'plan_limit', planLimit },
    });
    await pick();

    await userEvent.click(within(await dialog()).getByRole('button', { name: 'Importar' }));

    expect(await within(await dialog()).findByRole('alert')).toHaveTextContent('500 grids');
  });

  it('keeps "Importar" off without connection', async () => {
    await pick();
    await dialog();

    deps.tableSessionApi.emit({ kind: 'status', status: 'reconnecting' });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled());
  });
});
