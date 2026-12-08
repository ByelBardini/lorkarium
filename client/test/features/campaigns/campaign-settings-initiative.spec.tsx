import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { testDependencies, type TestDependencies } from '../../support/app-dependencies';
import { ANA } from '../../support/auth-api-fake';
import { detailOf, VHARN } from '../../support/campaigns-api-fake';
import { CampaignSettingsHarness } from '../../support/campaign-settings-harness';

const SWITCH = 'Jogadores rolam a própria iniciativa';
const FORMULA = 'Fórmula de iniciativa';

describe('campaign settings · the initiative card of "Permissões dos jogadores"', () => {
  let deps: TestDependencies;
  let harness: CampaignSettingsHarness;

  beforeEach(() => {
    deps = testDependencies();
    deps.authApi.answerMeWith(ANA);
    harness = new CampaignSettingsHarness(deps);
  });

  function section(): HTMLElement {
    return screen.getByRole('region', { name: 'Permissões dos jogadores' });
  }

  function formula(): HTMLElement {
    return within(section()).getByRole('textbox', { name: FORMULA });
  }

  async function switchOn(): Promise<void> {
    await userEvent.click(within(section()).getByRole('switch', { name: SWITCH }));
  }

  async function typeFormula(text: string): Promise<void> {
    await userEvent.clear(formula());
    await userEvent.type(formula(), text);
  }

  function saveButton(): HTMLElement {
    return within(harness.bar()).getByRole('button', { name: 'Salvar alterações' });
  }

  it('off: the switch with its hint and no formula field', async () => {
    await harness.open();

    const toggle = within(section()).getByRole('switch', { name: SWITCH });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(
      'Ao iniciar o combate, cada jogador rola a dele; a vez só começa quando você mandar.',
    );
    expect(within(section()).queryByRole('textbox', { name: FORMULA })).toBeNull();
  });

  it('switching it on shows the formula at 1d20, described by its hint', async () => {
    await harness.open();

    await switchOn();

    expect(formula()).toHaveValue('1d20');
    expect(formula()).toHaveAccessibleDescription(
      'O jogador soma o modificador dele a ela: 1d20 + 5+1d6.',
    );
  });

  it('an unreadable formula says why in the field and locks the save', async () => {
    await harness.open();
    await switchOn();

    await typeFormula('2d');

    expect(formula()).toHaveAttribute('aria-invalid', 'true');
    expect(formula()).toHaveAccessibleDescription('Fórmula ilegível: Faltou o número de faces.');
    expect(saveButton()).toBeDisabled();
  });

  it('a formula with a table die is refused in the field', async () => {
    await harness.open();
    await switchOn();

    await typeFormula('1d20+1dF');

    expect(formula()).toHaveAccessibleDescription(
      'A fórmula de iniciativa só leva dados numerados e números: nada de dado da mesa.',
    );
  });

  it('a readable formula goes in the PATCH with the switch', async () => {
    await harness.open();
    deps.campaignsApi.answer('update', {
      ok: true,
      value: detailOf(VHARN, { playersRollInitiative: true, initiativeFormula: '2d6' }),
    });
    await switchOn();
    await typeFormula('2d6');

    await harness.save();

    await waitFor(() =>
      expect(harness.lastUpdateInput()).toEqual({
        playersRollInitiative: true,
        initiativeFormula: '2d6',
      }),
    );
  });

  it('switched off with an unreadable formula typed: the hidden field neither blocks nor goes', async () => {
    await harness.open({ playersRollInitiative: true });
    await typeFormula('2d');

    await userEvent.click(within(section()).getByRole('switch', { name: SWITCH }));
    await harness.save();

    await waitFor(() =>
      expect(harness.lastUpdateInput()).toEqual({ playersRollInitiative: false }),
    );
  });

  it('the server refusing the formula shows the refusal in the field', async () => {
    await harness.open({ playersRollInitiative: true });
    deps.campaignsApi.answer('update', { ok: false, failure: { kind: 'invalid' } });
    await typeFormula('3d6');

    await harness.save();

    await waitFor(() =>
      expect(formula()).toHaveAccessibleDescription(
        'A mesa recusou essa fórmula. Confira a notação, por exemplo 1d20.',
      ),
    );
    expect(formula()).toHaveAttribute('aria-invalid', 'true');
  });

  it('a server refusal with the formula untouched leaves the field alone', async () => {
    await harness.open({ playersRollInitiative: true });
    deps.campaignsApi.answer('update', { ok: false, failure: { kind: 'invalid' } });
    await userEvent.click(
      within(section()).getByRole('switch', { name: 'Jogadores excluem os próprios tokens' }),
    );

    await harness.save();

    await waitFor(() => expect(deps.campaignsApi.callsOf('update')).toHaveLength(1));
    expect(formula()).not.toHaveAttribute('aria-invalid', 'true');
  });
});
