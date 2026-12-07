import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { VHARN } from '../../support/campaigns-api-fake';
import { LORK_ROLL_ID, lorkChosen } from '../../support/custom-dice-fakes';
import { lorkClosingIn } from '../../support/custom-roll-fixtures';
import { openVharnWithRoster, renderDicePanel } from '../../support/dice-panel-harness';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';

const CHOICE = /Escolha as faces mistas/;

function revealLork(deps: TestDependencies): void {
  deps.tableSessionApi.emitTo(VHARN.id, {
    kind: 'diceRolled',
    event: lorkClosingIn(2400 + 252_000),
  });
  act(() => deps.diceClock.advance(2400));
}

function choiceBox(): HTMLElement {
  return screen.getByRole('group', { name: CHOICE });
}

function confirm(): HTMLElement {
  return within(choiceBox()).getByRole('button', {
    name: /Confirmar escolha|Enviando|Escolha enviada/,
  });
}

describe('MixedFaceChoice', () => {
  let deps: TestDependencies;

  beforeEach(() => {
    deps = testDependencies();
    openVharnWithRoster(deps);
    renderDicePanel(deps);
    revealLork(deps);
  });

  it('each mixed face is a radiogroup of its options; nothing is picked and "Confirmar" waits', () => {
    const face = within(choiceBox()).getByRole('radiogroup', { name: 'Face mista 1' });
    const options = within(face).getAllByRole('radio');
    expect(options.map((option) => option.textContent)).toEqual(['Sucesso', 'Falha']);
    expect(options.every((option) => option.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(confirm()).toBeDisabled();
  });

  it('confirming sends one dice:choose with every pick, then waits for the dice:chosen', async () => {
    deps.dice.chooseAnswer = { ok: true, parts: lorkChosen().parts };
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Falha' }));
    expect(screen.getByRole('radio', { name: 'Falha' })).toHaveAttribute('aria-checked', 'true');
    await user.click(confirm());
    expect(deps.dice.choices).toEqual([
      { campaignId: VHARN.id, rollId: LORK_ROLL_ID, picks: [{ part: 0, die: 1, option: 1 }] },
    ]);
    expect(confirm()).toHaveTextContent('Escolha enviada');
    expect(confirm()).toBeDisabled();
    deps.tableSessionApi.emitTo(VHARN.id, { kind: 'diceChosen', event: lorkChosen() });
    expect(screen.queryByRole('group', { name: CHOICE })).toBeNull();
  });

  it('a refused choice (time over) goes back to the confirmed state with the sentence by the box', async () => {
    deps.dice.chooseAnswer = { ok: false, failure: { kind: 'roll_choice_expired' } };
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Sucesso' }));
    await user.click(confirm());
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O tempo para escolher acabou. A rolagem fica sem as mistas.',
    );
    expect(confirm()).toHaveTextContent('Confirmar escolha');
    expect(confirm()).toBeEnabled();
  });

  it('someone else chose first: the refusal says so', async () => {
    deps.dice.chooseAnswer = { ok: false, failure: { kind: 'roll_already_chosen' } };
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Sucesso' }));
    await user.click(confirm());
    expect(screen.getByRole('alert')).toHaveTextContent('Essa rolagem já foi escolhida.');
  });
});
