import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DeleteDieConfirm } from '@/features/custom-dice/delete-die-confirm';
import { customDiceStoreOf } from '@/stores/custom-dice-store';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import { CustomDiceApiFake, CustomDiceEventsFake, LORK } from '../../support/custom-dice-fakes';

function renderConfirm() {
  const api = new CustomDiceApiFake();
  const store = customDiceStoreOf({ api, events: new CustomDiceEventsFake() }, VHARN.id);
  const closed: boolean[] = [];
  const link = { campaignId: VHARN.id, store, api, assets: new AssetsApiFake(), online: true };
  render(<DeleteDieConfirm die={LORK} link={link} onClose={(deleted) => closed.push(deleted)} />);
  return { api, closed, dialog: screen.getByRole('alertdialog', { name: 'Excluir Lork?' }) };
}

describe('DeleteDieConfirm', () => {
  it('says the history keeps the rolls and the code stops rolling', () => {
    const { dialog } = renderConfirm();
    expect(dialog).toHaveTextContent('Uma fórmula com dL deixa de rolar.');
  });

  it('"Manter" closes without deleting', async () => {
    const { api, closed, dialog } = renderConfirm();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Manter' }));
    expect(closed).toEqual([false]);
    expect(api.answers.callsOf('deleteDie')).toEqual([]);
  });

  it('a refusal stays in the dialog, which stays open', async () => {
    const { api, closed, dialog } = renderConfirm();
    api.answers.answer('deleteDie', { ok: false, failure: { kind: 'forbidden' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Só o mestre muda os dados da mesa.',
    );
    expect(closed).toEqual([]);
  });

  it('deleted, it closes saying so', async () => {
    const { closed, dialog } = renderConfirm();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(closed).toEqual([true]);
  });
});
