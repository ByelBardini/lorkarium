import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { InitiativeModifierField } from '@/features/combat/initiative-modifier-field';

function TypedField({ problem = null }: Readonly<{ problem?: string | null }>) {
  const [text, setText] = useState('');
  return (
    <InitiativeModifierField
      name="Lobo"
      formula="1d20"
      value={text}
      problem={problem}
      disabled={false}
      onChange={setText}
    />
  );
}

const field = () => screen.getByRole('textbox', { name: 'Modificador de iniciativa de Lobo' });

describe('InitiativeModifierField', () => {
  it('a readable modifier previews the whole roll, tied to the field', async () => {
    render(<TypedField />);

    await userEvent.type(field(), '-1');

    expect(field()).toHaveAccessibleDescription('Rola 1d20-1');
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('an unreadable modifier shows nothing while it is typed', async () => {
    render(<TypedField />);

    await userEvent.type(field(), '5+d');

    expect(field()).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/^Rola /)).not.toBeInTheDocument();
  });

  it('a refusal takes the place of the preview and marks the field', () => {
    render(<TypedField problem="Essa iniciativa já foi rolada." />);

    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAccessibleDescription('Essa iniciativa já foi rolada.');
  });
});
