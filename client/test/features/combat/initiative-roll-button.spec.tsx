import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { InitiativeRollButton } from '@/features/combat/initiative-roll-button';

/** Plays the server for the button: keeps each modifier sent and answers with the given refusal
 *  (`null` = confirmed), or holds the answer until `release`. */
class InitiativeRollFake {
  readonly sent: string[] = [];
  refusal: string | null = null;
  private pending: ((answer: string | null) => void) | null = null;
  holdNext = false;

  readonly roll = (modifier: string): Promise<string | null> => {
    this.sent.push(modifier);
    if (!this.holdNext) return Promise.resolve(this.refusal);
    return new Promise((resolve) => {
      this.pending = resolve;
    });
  };

  release(answer: string | null): void {
    this.pending?.(answer);
  }
}

describe('InitiativeRollButton', () => {
  let server: InitiativeRollFake;

  beforeEach(() => {
    server = new InitiativeRollFake();
  });

  function renderButton(formula = '1d20', disabled = false): void {
    render(
      <InitiativeRollButton
        name="Kael"
        formula={formula}
        disabled={disabled}
        onRoll={server.roll}
      />,
    );
  }

  async function open(): Promise<void> {
    await userEvent.click(screen.getByRole('button', { name: 'Rolar iniciativa de Kael' }));
  }

  const field = () => screen.getByRole('textbox', { name: 'Modificador de iniciativa de Kael' });

  it('opens with the table formula before the modifier and previews the whole roll', async () => {
    renderButton('2d6');
    await open();

    expect(screen.getByText('2d6 +')).toBeInTheDocument();
    await userEvent.type(field(), '5+1d6');
    expect(screen.getByText('Rola 2d6+5+1d6')).toBeInTheDocument();
  });

  it('Enter rolls the modifier and closes once confirmed', async () => {
    renderButton();
    await open();

    await userEvent.type(field(), ' 5+1d6 {Enter}');

    expect(server.sent).toEqual(['5+1d6']);
    expect(screen.queryByRole('textbox', { name: /Modificador/ })).not.toBeInTheDocument();
  });

  it('"Rolar" with an empty modifier rolls the formula alone', async () => {
    renderButton();
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Rolar' }));

    expect(server.sent).toEqual(['']);
  });

  it('an unreadable modifier says why in the field and sends nothing', async () => {
    renderButton();
    await open();

    await userEvent.type(field(), '5+d{Enter}');

    expect(server.sent).toEqual([]);
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAccessibleDescription(/^Modificador ilegível: /);
  });

  it('a table die in the modifier is refused before sending', async () => {
    renderButton();
    await open();

    await userEvent.type(field(), '1dF{Enter}');

    expect(server.sent).toEqual([]);
    expect(field()).toHaveAccessibleDescription(/dado da mesa/);
  });

  it('a refusal of the server stays in the field, with what was typed', async () => {
    server.refusal = 'Essa iniciativa já foi rolada.';
    renderButton();
    await open();

    await userEvent.type(field(), '3{Enter}');

    expect(field()).toHaveValue('3');
    expect(field()).toHaveAccessibleDescription('Essa iniciativa já foi rolada.');
  });

  it('while the roll is on its way "Rolar" keeps its label, busy and off', async () => {
    server.holdNext = true;
    renderButton();
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Rolar' }));

    const rolling = screen.getByRole('button', { name: 'Rolar' });
    expect(rolling).toBeDisabled();
    expect(rolling).toHaveAttribute('aria-busy', 'true');
  });

  it('Esc closes without rolling', async () => {
    renderButton();
    await open();

    await userEvent.type(field(), '5');
    await userEvent.keyboard('{Escape}');

    expect(server.sent).toEqual([]);
    expect(screen.queryByRole('textbox', { name: /Modificador/ })).not.toBeInTheDocument();
  });

  it('disabled, the dice does not open', () => {
    renderButton('1d20', true);

    expect(screen.getByRole('button', { name: 'Rolar iniciativa de Kael' })).toBeDisabled();
  });
});
