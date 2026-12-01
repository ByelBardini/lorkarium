import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SwitchField } from '@/components/switch-field';

const FREE_MOVE_HINT = 'Os jogadores arrastam os tokens sem prender na casa.';

describe('SwitchField', () => {
  it('the switch is named by the label and described by the hint', () => {
    render(
      <SwitchField
        label="Movimento livre"
        hint={FREE_MOVE_HINT}
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );

    const toggle = screen.getByRole('switch', { name: 'Movimento livre' });
    expect(toggle).toHaveAccessibleDescription(FREE_MOVE_HINT);
    expect(toggle).not.toBeChecked();
  });

  it('a click asks to turn it on', async () => {
    const onCheckedChange = vi.fn<(checked: boolean) => void>();
    render(<SwitchField label="Grid visível" checked={false} onCheckedChange={onCheckedChange} />);

    await userEvent.click(screen.getByRole('switch', { name: 'Grid visível' }));

    expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('clicking the label toggles it too', async () => {
    const onCheckedChange = vi.fn<(checked: boolean) => void>();
    render(<SwitchField label="Grid visível" checked onCheckedChange={onCheckedChange} />);

    await userEvent.click(screen.getByText('Grid visível'));

    expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('disabled turns the switch off and a click calls nothing', async () => {
    const onCheckedChange = vi.fn<(checked: boolean) => void>();
    render(<SwitchField label="Grid visível" checked disabled onCheckedChange={onCheckedChange} />);

    const toggle = screen.getByRole('switch', { name: 'Grid visível' });
    expect(toggle).toBeDisabled();
    await userEvent.click(toggle);

    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it('without a hint the switch has no description', () => {
    render(<SwitchField label="Grid visível" checked onCheckedChange={vi.fn()} />);

    expect(screen.getByRole('switch', { name: 'Grid visível' })).not.toHaveAttribute(
      'aria-describedby',
    );
  });

  it('the description follows a new hint', () => {
    const { rerender } = render(
      <SwitchField
        label="Lembrar o que foi visto"
        hint="Liga com a visão."
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );

    rerender(
      <SwitchField
        label="Lembrar o que foi visto"
        hint="Ligue a visão para lembrar."
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('switch', { name: 'Lembrar o que foi visto' }),
    ).toHaveAccessibleDescription('Ligue a visão para lembrar.');
  });
});
