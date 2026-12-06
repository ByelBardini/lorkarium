import { describe, expect, it } from 'vitest';
import DiceStage from '@/components/dice-stage.astro';
import { renderAstro } from '../support/render-astro';

describe('DiceStage', () => {
  it('marks the stage the dice script looks for', async () => {
    const page = await renderAstro(DiceStage);

    expect(page.querySelectorAll('[data-dice-stage]')).toHaveLength(1);
  });

  it('puts the dice capture as the poster, with alt and intrinsic size', async () => {
    const page = await renderAstro(DiceStage);

    const poster = page.querySelector('[data-dice-stage] img[data-dice-poster]');
    expect(poster?.getAttribute('alt')).toMatch(/dados 3D/i);
    expect(Number(poster?.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(poster?.getAttribute('height'))).toBeGreaterThan(0);
  });

  it('keeps the roll button hidden until the script shows it', async () => {
    const page = await renderAstro(DiceStage);

    const roll = page.querySelector('[data-dice-stage] button[data-dice-roll]');
    expect(roll?.textContent?.trim()).toBe('Rolar o d20');
    expect(roll?.getAttribute('type')).toBe('button');
    expect(roll?.hasAttribute('hidden')).toBe(true);
  });

  it('announces the total in a polite live region', async () => {
    const page = await renderAstro(DiceStage);

    expect(
      page.querySelector('[data-dice-stage] [data-dice-total]')?.getAttribute('aria-live'),
    ).toBe('polite');
  });

  it('has no scroll reveal', async () => {
    const page = await renderAstro(DiceStage);

    expect(page.querySelector('[data-reveal]')).toBeNull();
  });
});
