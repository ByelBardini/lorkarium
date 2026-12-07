import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CustomDieSymbolDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { SymbolDialog } from '@/features/custom-dice/symbol-dialog';
import { customDiceStoreOf } from '@/stores/custom-dice-store';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import {
  CustomDiceApiFake,
  CustomDiceEventsFake,
  FALHA,
  SUCESSO,
} from '../../support/custom-dice-fakes';

function renderDialog(online = true, editing: CustomDieSymbolDto | null = null) {
  const api = new CustomDiceApiFake();
  const store = customDiceStoreOf({ api, events: new CustomDiceEventsFake() }, VHARN.id);
  const link = { campaignId: VHARN.id, store, api, assets: new AssetsApiFake(), online };
  let closes = 0;
  render(
    <SymbolDialog
      link={link}
      symbols={[SUCESSO, FALHA]}
      editing={editing}
      onClose={() => (closes += 1)}
    />,
  );
  return { api, closes: () => closes };
}

describe('SymbolDialog', () => {
  it('"Criar símbolo" waits for a name that is more than spaces, saying so under Nome', async () => {
    renderDialog();
    const create = screen.getByRole('button', { name: 'Criar símbolo' });
    const name = screen.getByLabelText('Nome');
    expect(create).toBeDisabled();
    expect(name).toHaveAccessibleDescription('Informe o nome do símbolo.');
    await userEvent.type(name, '   ');
    expect(create).toBeDisabled();
    await userEvent.type(name, 'Vantagem');
    expect(create).toBeEnabled();
    expect(name).not.toHaveAccessibleDescription('Informe o nome do símbolo.');
  });

  it('a new symbol starts gold with no pair', () => {
    renderDialog();
    expect(screen.getByRole('radio', { name: 'Ouro' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Anula' })).toHaveTextContent('Nenhum');
  });

  // A named symbol, so only the connection holds the buttons.
  it('offline, the fields, "Salvar alterações" and "Excluir" wait', () => {
    renderDialog(false, SUCESSO);
    expect(screen.getByLabelText('Nome')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Excluir Sucesso' })).toBeDisabled();
  });

  it('"Cancelar" closes without sending', async () => {
    const { api, closes } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(closes()).toBe(1);
    expect(api.answers.callsOf('createSymbol')).toEqual([]);
  });
});
