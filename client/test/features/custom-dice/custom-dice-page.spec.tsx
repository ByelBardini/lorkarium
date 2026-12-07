import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PLAN_LIMITS, type CustomDieDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { VHARN } from '../../support/campaigns-api-fake';
import { FATE, LORK, vharnCatalog } from '../../support/custom-dice-fakes';
import { dieCard, renderCustomDice } from './custom-dice-harness';

const IDS = [
  'a1000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000002',
  'a1000000-0000-4000-8000-000000000003',
  'a1000000-0000-4000-8000-000000000004',
  'a1000000-0000-4000-8000-000000000005',
];

function fiveDice(): CustomDieDto[] {
  return IDS.map((id, index) => ({ ...FATE, id, code: `F${index}`, name: `Fate ${index}` }));
}

describe('CustomDiceCatalogPage', () => {
  it('shows a skeleton of the cards while the list is on its way', async () => {
    const { release } = renderCustomDiceHeld();
    expect(screen.getByLabelText('Carregando os dados…')).toHaveAttribute('aria-busy', 'true');
    await act(async () => release());
    expect(screen.queryByLabelText('Carregando os dados…')).toBeNull();
  });

  it('lists each die as a card with its code, shape and the symbols its faces give', async () => {
    renderCustomDice();
    const lork = await screen.findByRole('button', { name: 'Editar Lork' });
    expect(lork).toHaveTextContent('dL');
    expect(lork).toHaveTextContent('Forma d4');
    expect(lork).toHaveTextContent('Sucesso · Falha');
    expect(dieCard('Fate')).toHaveTextContent('Só valores: soma no total');
  });

  it('counts the dice against the plan', async () => {
    renderCustomDice();
    expect(await screen.findByText(/2 de 20 dados do plano\./)).toBeInTheDocument();
  });

  it('lists the table symbols on top, with the one each cancels', async () => {
    renderCustomDice();
    const strip = await screen.findByRole('region', { name: 'Símbolos da mesa' });
    expect(
      within(strip).getByRole('button', { name: 'Editar o símbolo Sucesso' }),
    ).toHaveTextContent('Sucessoanula Falha');
  });

  it('a table with no dice says how to start', async () => {
    renderCustomDice({ catalog: { symbols: [], dice: [] } });
    expect(await screen.findByText(/A mesa não tem dados personalizados\./)).toBeInTheDocument();
  });

  it('a failed list says so and "Tentar de novo" asks again', async () => {
    const { api } = renderCustomDice({
      script: (fake) => fake.answers.answer('list', { ok: false, failure: { kind: 'offline' } }),
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não deu para carregar os dados da mesa. Confira a conexão.');
    api.answers.clear('list');
    await userEvent.click(within(alert).getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'Editar Lork' })).toBeInTheDocument();
    expect(api.answers.callsOf('list')).toEqual([VHARN.id, VHARN.id]);
  });

  it('offline, the list stays readable and every command waits with "Reconectando…"', async () => {
    renderCustomDice({ online: false });
    await screen.findByRole('button', { name: 'Editar Lork' });
    expect(screen.getByRole('status')).toHaveTextContent('Reconectando…');
    expect(screen.getByRole('button', { name: 'Novo dado' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Novo símbolo' })).toBeDisabled();
  });

  it('coming back online gives the commands back', async () => {
    const { goOnline } = renderCustomDice({ online: false });
    await screen.findByRole('button', { name: 'Editar Lork' });
    goOnline(true);
    expect(screen.getByRole('button', { name: 'Novo dado' })).toBeEnabled();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('on the Grátis plan the page says which plan has custom dice and keeps "Novo dado" off', async () => {
    renderCustomDice({ catalog: { symbols: [], dice: [] }, limits: PLAN_LIMITS.free });
    expect(
      await screen.findByText('Dados personalizados estão disponíveis a partir do plano Narrador.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo dado' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.queryByRole('region', { name: 'Símbolos da mesa' })).toBeNull();
  });

  it('the 6th die on the Narrador plan is refused with the plan sentence', async () => {
    renderCustomDice({ catalog: vharnCatalog({ dice: fiveDice() }), limits: PLAN_LIMITS.narrador });
    await screen.findByRole('button', { name: 'Editar Fate 0' });
    const create = screen.getByRole('button', { name: 'Novo dado' });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(create);
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Esta mesa usa o plano Narrador, que permite até 5 dados personalizados por mesa.',
    );
    expect(screen.queryByRole('dialog', { name: 'Novo dado' })).toBeNull();
  });

  it('a die past the plan shows the "Só leitura" lock on its card', async () => {
    renderCustomDice({ catalog: vharnCatalog({ dice: [FATE, { ...LORK, planLocked: true }] }) });
    expect(await screen.findByRole('button', { name: 'Editar Lork' })).toHaveTextContent(
      'Só leitura',
    );
    expect(dieCard('Fate')).not.toHaveTextContent('Só leitura');
  });

  it('the search keeps the dice whose name holds the text, case aside', async () => {
    renderCustomDice();
    await screen.findByRole('button', { name: 'Editar Lork' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar dado' }), 'LOR');
    expect(screen.getByRole('button', { name: 'Editar Lork' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar Fate' })).toBeNull();
  });

  it('a search with no die says "Nenhum dado com esse nome."', async () => {
    renderCustomDice();
    await screen.findByRole('button', { name: 'Editar Lork' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar dado' }), 'Genesys');
    expect(screen.getByText('Nenhum dado com esse nome.')).toBeInTheDocument();
  });

  it('a customDice:changed from another master redraws the cards', async () => {
    const { events } = renderCustomDice();
    await screen.findByRole('button', { name: 'Editar Lork' });
    act(() => events.changed(VHARN.id, vharnCatalog({ dice: [FATE] })));
    expect(screen.queryByRole('button', { name: 'Editar Lork' })).toBeNull();
    expect(screen.getByText(/1 de 20 dados do plano\./)).toBeInTheDocument();
  });
});

// The list held until the test calls `release`.
function renderCustomDiceHeld() {
  let release = (): void => undefined;
  renderCustomDice({
    script: (api) => {
      const hold = api.answers.hold('list');
      release = () => hold({ ok: true, value: vharnCatalog() });
    },
  });
  return { release: () => release() };
}
