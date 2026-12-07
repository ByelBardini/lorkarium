import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  FALHA_ID,
  FATE,
  FATE_ID,
  LORK,
  LORK_ID,
  SUCESSO_ID,
  SUCESSO,
  vharnCatalog,
} from '../../support/custom-dice-fakes';
import { VHARN } from '../../support/campaigns-api-fake';
import { dieSheet, renderCustomDice } from './custom-dice-harness';

const BLANK = { label: '', imageAssetId: null, options: [] };

async function openNewDie(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: 'Novo dado' }));
  return dieSheet('Novo dado');
}

async function openDie(name: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: `Editar ${name}` }));
  return dieSheet(`Editar ${name}`);
}

async function pickShape(sheet: HTMLElement, shape: string): Promise<void> {
  await userEvent.click(within(sheet).getByRole('combobox', { name: 'Forma' }));
  await userEvent.click(await screen.findByRole('option', { name: shape }));
}

function faces(sheet: HTMLElement): HTMLElement[] {
  return within(within(sheet).getByRole('radiogroup', { name: 'Face em edição' })).getAllByRole(
    'radio',
  );
}

function gives(sheet: HTMLElement, legend = 'Dá'): HTMLElement {
  return within(sheet).getByRole('group', { name: legend });
}

describe('DieEditorSheet', () => {
  it('a new die starts as a d6, and the shape sets the number of faces', async () => {
    renderCustomDice();
    const sheet = await openNewDie();
    expect(faces(sheet)).toHaveLength(6);
    await pickShape(sheet, 'd8');
    expect(faces(sheet)).toHaveLength(8);
    expect(faces(sheet)[0]).toHaveAttribute('aria-checked', 'true');
  });

  it('creating the d8 of Lork sends its 8 faces: ×2, mixed and label', async () => {
    const { api } = renderCustomDice();
    const sheet = await openNewDie();
    await userEvent.type(within(sheet).getByLabelText('Nome'), 'Lork d8');
    await userEvent.type(within(sheet).getByLabelText('Código'), 'L8');
    await pickShape(sheet, 'd8');
    await userEvent.click(within(gives(sheet)).getByRole('button', { name: 'Sucesso' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Mais um Sucesso' }));
    await userEvent.click(faces(sheet)[1]!);
    await userEvent.click(within(gives(sheet)).getByRole('button', { name: 'Falha' }));
    await userEvent.click(
      within(sheet).getByRole('switch', {
        name: 'Face mista: quem rola escolhe entre duas opções',
      }),
    );
    await userEvent.click(within(gives(sheet, 'Ou dá')).getByRole('button', { name: 'Sucesso' }));
    await userEvent.click(faces(sheet)[2]!);
    await userEvent.type(within(sheet).getByLabelText('Rótulo'), 'X');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Criar dado' }));
    expect(api.answers.callsOf('createDie')).toEqual([
      {
        name: 'Lork d8',
        code: 'L8',
        shape: 'd8',
        faces: [
          { ...BLANK, options: [{ symbols: [{ symbolId: SUCESSO_ID, count: 2 }], value: null }] },
          {
            ...BLANK,
            options: [
              { symbols: [{ symbolId: FALHA_ID, count: 1 }], value: null },
              { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null },
            ],
          },
          { ...BLANK, label: 'X' },
          BLANK,
          BLANK,
          BLANK,
          BLANK,
          BLANK,
        ],
      },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Novo dado' })).toBeNull());
  });

  it('a pressed symbol pressed again leaves the face', async () => {
    renderCustomDice();
    const sheet = await openNewDie();
    const sucesso = within(gives(sheet)).getByRole('button', { name: 'Sucesso' });
    await userEvent.click(sucesso);
    expect(sucesso).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(sucesso);
    expect(sucesso).toHaveAttribute('aria-pressed', 'false');
    expect(within(sheet).queryByRole('button', { name: 'Mais um Sucesso' })).toBeNull();
  });

  it('a code already in the table is refused under "Código", keeping what was typed', async () => {
    const { api } = renderCustomDice({
      script: (fake) =>
        fake.answers.answer('createDie', { ok: false, failure: { kind: 'code_taken' } }),
    });
    const sheet = await openNewDie();
    await userEvent.type(within(sheet).getByLabelText('Nome'), 'Fudge');
    await userEvent.type(within(sheet).getByLabelText('Código'), 'F');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Criar dado' }));
    const code = within(sheet).getByLabelText('Código');
    await waitFor(() => expect(code).toHaveAttribute('aria-invalid', 'true'));
    expect(code).toHaveAccessibleDescription('Já há um dado com o código F nesta mesa.');
    expect(within(sheet).getByLabelText('Nome')).toHaveValue('Fudge');
    expect(api.answers.callsOf('createDie')).toHaveLength(1);
  });

  it('"Criar dado" waits for a name and a valid code, saying what is missing', async () => {
    renderCustomDice();
    const sheet = await openNewDie();
    const create = within(sheet).getByRole('button', { name: 'Criar dado' });
    expect(create).toBeDisabled();
    expect(within(sheet).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Informe o nome do dado.',
    );
    await userEvent.type(within(sheet).getByLabelText('Nome'), 'Moeda');
    expect(within(sheet).getByLabelText('Código')).toHaveAccessibleDescription(
      'Informe o código: uma letra e até 7 letras ou números, como L4, F, Lk8.',
    );
    await userEvent.type(within(sheet).getByLabelText('Código'), 'M');
    expect(create).toBeEnabled();
    expect(sheet).toHaveTextContent('Na fórmula: 2dM.');
  });

  // Regression: "Lork d4" with code "4L" kept "Criar dado" off and said nothing (2026-12-07).
  it('the die of the print: a code starting with a digit is named under "Código", and fixed it reaches the grid', async () => {
    const { api, events } = renderCustomDice();
    const sheet = await openNewDie();
    await userEvent.type(within(sheet).getByLabelText('Nome'), 'Lork d4');
    await userEvent.type(within(sheet).getByLabelText('Código'), '4L');
    await pickShape(sheet, 'd4');
    await userEvent.click(faces(sheet)[3]!);
    await userEvent.type(within(sheet).getByLabelText('Rótulo'), '4');
    await userEvent.type(within(sheet).getByLabelText('Valor'), '1');
    await userEvent.click(within(gives(sheet)).getByRole('button', { name: 'Sucesso' }));
    const code = within(sheet).getByLabelText('Código');
    expect(code).toHaveAttribute('aria-invalid', 'true');
    expect(code).toHaveAccessibleDescription(
      '"4L" não serve: o código começa por uma letra (A a Z), como L4, F, Lk8.',
    );
    expect(sheet).not.toHaveTextContent('Na fórmula');
    expect(within(sheet).getByRole('button', { name: 'Criar dado' })).toBeDisabled();
    await userEvent.clear(code);
    await userEvent.type(code, 'L4');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Criar dado' }));
    const sent = {
      name: 'Lork d4',
      code: 'L4',
      shape: 'd4' as const,
      faces: [
        BLANK,
        BLANK,
        BLANK,
        {
          ...BLANK,
          label: '4',
          options: [{ symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: 1 }],
        },
      ],
    };
    expect(api.answers.callsOf('createDie')).toEqual([sent]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Novo dado' })).toBeNull());
    const created = { ...sent, id: 'b2000000-0000-4000-8000-000000000001', planLocked: false };
    act(() => events.changed(VHARN.id, vharnCatalog({ dice: [FATE, LORK, created] })));
    expect(screen.getByRole('button', { name: 'Editar Lork d4' })).toHaveTextContent('dL4');
  });

  it('a face giving a symbol the table lost says which face, beside the buttons', async () => {
    renderCustomDice({ catalog: vharnCatalog({ symbols: [SUCESSO] }) });
    const sheet = await openDie('Lork');
    await userEvent.type(within(sheet).getByLabelText('Nome'), '!');
    const save = within(sheet).getByRole('button', { name: 'Salvar alterações' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(
      'A face 3 dá um símbolo que a mesa não tem mais: tire-o dessa face.',
    );
  });

  it('an existing die keeps its code and shape fixed', async () => {
    renderCustomDice();
    const sheet = await openDie('Fate');
    expect(within(sheet).getByLabelText('Código')).toBeDisabled();
    expect(within(sheet).getByRole('combobox', { name: 'Forma' })).toBeDisabled();
  });

  it('saving an edit sends the name and the faces, the value of a face included', async () => {
    const { api } = renderCustomDice();
    const sheet = await openDie('Fate');
    const value = within(sheet).getByLabelText('Valor');
    expect(value).toHaveValue('1');
    await userEvent.clear(value);
    await userEvent.type(value, '-2');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Salvar alterações' }));
    expect(api.answers.callsOf('updateDie')).toEqual([
      {
        customDieId: FATE_ID,
        changes: {
          name: 'Fate',
          faces: [
            { ...BLANK, label: '+', options: [{ symbols: [], value: -2 }] },
            ...FATE.faces.slice(1),
          ],
        },
      },
    ]);
  });

  it('Esc on a changed form undoes the change and keeps the sheet; on an untouched one, closes it', async () => {
    renderCustomDice();
    const sheet = await openDie('Fate');
    const name = within(sheet).getByLabelText('Nome');
    await userEvent.type(name, 'x');
    await userEvent.keyboard('{Escape}');
    expect(dieSheet('Editar Fate')).toBeInTheDocument();
    expect(name).toHaveValue('Fate');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar Fate' })).toBeNull());
  });

  it('"Excluir Lork" asks first, then deletes the die and closes the sheet', async () => {
    const { api } = renderCustomDice();
    const sheet = await openDie('Lork');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Excluir Lork' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Excluir Lork?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Excluir' }));
    expect(api.answers.callsOf('deleteDie')).toEqual([LORK_ID]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar Lork' })).toBeNull());
  });

  it('a die past the plan opens read only, with the plan sentence', async () => {
    renderCustomDice({ catalog: vharnCatalog({ dice: [FATE, { ...LORK, planLocked: true }] }) });
    const sheet = await openDie('Lork');
    expect(within(sheet).getByLabelText('Nome')).toBeDisabled();
    expect(within(sheet).queryByRole('button', { name: 'Salvar alterações' })).toBeNull();
    expect(sheet).toHaveTextContent('passou do limite do plano da mesa');
  });
});
