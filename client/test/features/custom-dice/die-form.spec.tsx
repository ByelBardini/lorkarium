import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CreateCustomDieRequestDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { DieForm, type DieFormProps } from '@/features/custom-dice/die-form';
import { dieDraftOf, newDieDraft } from '@/features/custom-dice/die-form-draft';
import type { CustomDiceResult } from '@/services/custom-dice-api';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { FALHA, FATE, LORK, SUCESSO } from '../../support/custom-dice-fakes';

type Sent = CreateCustomDieRequestDto[];

function renderForm(overrides: Partial<DieFormProps> = {}, answer?: CustomDiceResult<unknown>) {
  const sent: Sent = [];
  const props: DieFormProps = {
    mode: 'edit',
    label: 'Lork',
    initial: dieDraftOf(LORK),
    symbols: [SUCESSO, FALHA],
    images: { campaignId: VHARN.id, assets: new AssetsApiFake() },
    readOnly: false,
    online: true,
    onSubmit: (die) => {
      sent.push(die);
      return Promise.resolve(answer ?? { ok: true, value: null });
    },
    ...overrides,
  };
  render(<DieForm {...props} />);
  return { sent };
}

describe('DieForm', () => {
  it('a shape too small for the chosen face goes back to the first face', async () => {
    renderForm({ mode: 'new', label: 'Novo dado', initial: newDieDraft() });
    await userEvent.click(screen.getByRole('radio', { name: 'Face 6' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Forma' }));
    await userEvent.click(await screen.findByRole('option', { name: 'd4' }));
    expect(screen.getByRole('radio', { name: 'Face 1' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('region', { name: 'Face 1' })).toBeInTheDocument();
  });

  it('"Descartar" is off untouched and brings the saved die back after a change', async () => {
    renderForm();
    const discard = screen.getByRole('button', { name: 'Descartar' });
    expect(discard).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Rótulo'), 'S');
    await userEvent.click(discard);
    expect(screen.getByLabelText('Rótulo')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
  });

  // A whole die to create, so only the connection holds "Criar dado".
  it('offline, the fields and the save wait', () => {
    renderForm({ mode: 'new', label: 'Novo dado', initial: dieDraftOf(FATE), online: false });
    expect(screen.getByLabelText('Nome')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Criar dado' })).toBeDisabled();
  });

  it('a refusal other than the code says why above the buttons, keeping the change', async () => {
    renderForm({}, { ok: false, failure: { kind: 'invalid_die' } });
    await userEvent.type(screen.getByLabelText('Rótulo'), 'S');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O dado não fecha: confira as faces e os símbolos.',
    );
    expect(screen.getByLabelText('Rótulo')).toHaveValue('S');
  });

  it('a face pointing at a symbol the table lost cannot be saved', async () => {
    const { sent } = renderForm({ symbols: [SUCESSO] });
    await userEvent.type(screen.getByLabelText('Nome'), '!');
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
    expect(sent).toEqual([]);
  });

  it('typing a change sends only after "Salvar alterações", once', async () => {
    const { sent } = renderForm({ initial: dieDraftOf(FATE), label: 'Fate', symbols: [] });
    await userEvent.type(screen.getByLabelText('Nome'), ' 2');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.name).toBe('Fate 2');
  });
});
