import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CustomDieDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { DieCardGrid } from '@/features/custom-dice/die-card-grid';
import { FALHA, FATE, LORK, SUCESSO } from '../../support/custom-dice-fakes';

describe('DieCardGrid', () => {
  it('a card shows one face chip per face of the die', () => {
    render(<DieCardGrid shown={[LORK]} symbols={[SUCESSO, FALHA]} onOpen={() => undefined} />);
    expect(
      screen.getByRole('button', { name: 'Editar Lork' }).querySelectorAll('[title]'),
    ).toHaveLength(4);
  });

  it('a click on a card opens that die', async () => {
    const opened: CustomDieDto[] = [];
    render(
      <DieCardGrid
        shown={[FATE, LORK]}
        symbols={[SUCESSO, FALHA]}
        onOpen={(die) => opened.push(die)}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Editar Lork' }));
    expect(opened).toEqual([LORK]);
  });

  it('nothing to show says "Nenhum dado com esse nome."', () => {
    render(<DieCardGrid shown={[]} symbols={[]} onOpen={() => undefined} />);
    expect(screen.getByText('Nenhum dado com esse nome.')).toBeInTheDocument();
  });
});
