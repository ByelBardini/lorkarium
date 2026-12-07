import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FALHA_ID, SUCESSO_ID } from '../../support/custom-dice-fakes';
import { renderCustomDice } from './custom-dice-harness';

async function openSymbol(name: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: `Editar o símbolo ${name}` }));
  return screen.findByRole('dialog', { name: `Editar o símbolo ${name}` });
}

async function openNewSymbol(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: 'Novo símbolo' }));
  return screen.findByRole('dialog', { name: 'Novo símbolo' });
}

async function pickCancels(dialog: HTMLElement, name: string): Promise<void> {
  await userEvent.click(within(dialog).getByRole('combobox', { name: 'Anula' }));
  await userEvent.click(await screen.findByRole('option', { name }));
}

describe('SymbolStrip', () => {
  it('creates a symbol with its name, color and no pair', async () => {
    const { api } = renderCustomDice();
    const dialog = await openNewSymbol();
    await userEvent.type(within(dialog).getByLabelText('Nome'), ' Vantagem ');
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Musgo' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar símbolo' }));
    expect(api.answers.callsOf('createSymbol')).toEqual([
      { name: 'Vantagem', color: 'moss', cancels: null },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Novo símbolo' })).toBeNull());
  });

  it('a new symbol may cancel one of the list', async () => {
    const { api } = renderCustomDice();
    const dialog = await openNewSymbol();
    await userEvent.type(within(dialog).getByLabelText('Nome'), 'Ameaça');
    await pickCancels(dialog, 'Sucesso');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar símbolo' }));
    expect(api.answers.callsOf('createSymbol')).toEqual([
      { name: 'Ameaça', color: 'gold', cancels: SUCESSO_ID },
    ]);
  });

  it('renaming a symbol sends it whole, its pair kept', async () => {
    const { api } = renderCustomDice();
    const dialog = await openSymbol('Sucesso');
    const name = within(dialog).getByLabelText('Nome');
    await userEvent.clear(name);
    await userEvent.type(name, 'Êxito');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect(api.answers.callsOf('updateSymbol')).toEqual([
      { symbolId: SUCESSO_ID, input: { name: 'Êxito', color: 'gold', cancels: FALHA_ID } },
    ]);
  });

  it('"Nenhum" undoes the pair', async () => {
    const { api } = renderCustomDice();
    const dialog = await openSymbol('Falha');
    await pickCancels(dialog, 'Nenhum');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect(api.answers.callsOf('updateSymbol')).toEqual([
      { symbolId: FALHA_ID, input: { name: 'Falha', color: '#7c3aed', cancels: null } },
    ]);
  });

  it('a symbol cannot cancel itself: its own name is not among the choices', async () => {
    renderCustomDice();
    const dialog = await openSymbol('Sucesso');
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Anula' }));
    expect(await screen.findByRole('option', { name: 'Falha' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Sucesso' })).toBeNull();
  });

  it('a name taken in the table is refused under "Nome"', async () => {
    renderCustomDice({
      script: (fake) =>
        fake.answers.answer('createSymbol', { ok: false, failure: { kind: 'symbol_name_taken' } }),
    });
    const dialog = await openNewSymbol();
    await userEvent.type(within(dialog).getByLabelText('Nome'), 'Falha');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar símbolo' }));
    const name = within(dialog).getByLabelText('Nome');
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    expect(name).toHaveAccessibleDescription('Já há um símbolo com esse nome nesta mesa.');
  });

  it('deleting a symbol in use is refused naming the dice that give it', async () => {
    const { api } = renderCustomDice({
      script: (fake) =>
        fake.answers.answer('deleteSymbol', {
          ok: false,
          failure: { kind: 'symbol_in_use', dice: ['Lork', 'Lork d8'] },
        }),
    });
    const dialog = await openSymbol('Sucesso');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir Sucesso' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Sucesso está nas faces de Lork, Lork d8. Tire o símbolo dessas faces antes de excluir.',
    );
    expect(api.answers.callsOf('deleteSymbol')).toEqual([SUCESSO_ID]);
    expect(screen.getByRole('dialog', { name: 'Editar o símbolo Sucesso' })).toBeInTheDocument();
  });

  it('deleting a symbol no face gives closes the dialog', async () => {
    const { api } = renderCustomDice();
    const dialog = await openSymbol('Falha');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir Falha' }));
    expect(api.answers.callsOf('deleteSymbol')).toEqual([FALHA_ID]);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Editar o símbolo Falha' })).toBeNull(),
    );
  });
});
