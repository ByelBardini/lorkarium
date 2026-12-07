import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TrayDieTile } from '@/features/dice/tray-die-tile';

function renderTile(count: number) {
  const calls: string[] = [];
  render(
    <TrayDieTile
      name="Lork"
      count={count}
      onAdd={() => calls.push('add')}
      onRemove={() => calls.push('remove')}
    >
      <span>dL</span>
    </TrayDieTile>,
  );
  return calls;
}

describe('TrayDieTile', () => {
  it('a die off the tray is one "Adicionar X" button, with no count and no "Tirar"', async () => {
    const calls = renderTile(0);
    const add = screen.getByRole('button', { name: 'Adicionar Lork' });
    expect(add).toHaveTextContent('dL');
    expect(add).not.toHaveAttribute('data-in-tray');
    expect(screen.queryByRole('button', { name: 'Tirar um Lork' })).toBeNull();
    await userEvent.click(add);
    expect(calls).toEqual(['add']);
  });

  it('a die on the tray shows the count in the corner, describes it and offers "Tirar um X"', async () => {
    const calls = renderTile(3);
    const add = screen.getByRole('button', { name: 'Adicionar Lork' });
    expect(add).toHaveAttribute('data-in-tray', 'true');
    expect(add).toHaveAccessibleDescription('3 na bandeja');
    expect(screen.getByText('3', { selector: '[aria-hidden="true"]' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Tirar um Lork' }));
    expect(calls).toEqual(['remove']);
  });
});
