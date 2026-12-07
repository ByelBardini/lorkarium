import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CustomFaces, CustomResult } from '@/features/dice/history-custom-result';
import { breakdownOf, type CustomPartBreakdown } from '@/lib/dice-breakdown';
import { FALHA, SUCESSO } from '../../support/custom-dice-fakes';
import { cancelledRolled, fateRolled, lorkClosingIn } from '../../support/custom-roll-fixtures';
import type { DiceRolledDto } from '@lorkarium/contracts';

function firstCustomOf(event: DiceRolledDto): CustomPartBreakdown {
  const custom = breakdownOf(event).parts[0]?.custom;
  if (!custom) throw new Error('The roll has no custom part: expected a tally on part 0.');
  return custom;
}

describe('CustomResult', () => {
  it('each net symbol: its color, the count in large serif type and its name', () => {
    render(
      <CustomResult
        custom={firstCustomOf(cancelledRolled())}
        total={0}
        modifier={null}
        choosing={false}
      />,
    );
    expect(screen.getByText('2')).toHaveClass('font-display', 'text-3xl');
    expect(screen.getByText('Sucesso')).toBeInTheDocument();
    expect(screen.getByText('3 Sucesso − 1 Falha')).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('large: the notice’s size', () => {
    render(
      <CustomResult
        custom={firstCustomOf(cancelledRolled())}
        total={0}
        modifier={null}
        choosing={false}
        large
      />,
    );
    expect(screen.getByText('2')).toHaveClass('text-5xl');
  });

  it('values only: the signed total, and where it came from when there is a modifier', () => {
    render(
      <CustomResult custom={firstCustomOf(fateRolled())} total={3} modifier={1} choosing={false} />,
    );
    expect(screen.getByText('+3')).toHaveClass('font-display');
    expect(screen.getByText('+2 nos dados, +1 de modificador')).toBeInTheDocument();
  });

  it('the mixed faces still open only while choosing', () => {
    const custom = firstCustomOf(lorkClosingIn(1000));
    const { rerender } = render(
      <CustomResult custom={custom} total={0} modifier={null} choosing />,
    );
    expect(screen.getByText('+ 1 à escolha')).toBeInTheDocument();
    rerender(<CustomResult custom={custom} total={0} modifier={null} choosing={false} />);
    expect(screen.queryByText('+ 1 à escolha')).toBeNull();
  });
});

describe('CustomFaces', () => {
  it('draws each face with the roll’s symbols: the title says what it gives', () => {
    render(<CustomFaces custom={firstCustomOf(lorkClosingIn(1000))} symbols={[SUCESSO, FALHA]} />);
    expect(screen.getByTitle('2 Sucesso')).toHaveTextContent('×2');
    expect(screen.getByTitle('Sucesso ou Falha')).toBeInTheDocument();
  });
});
