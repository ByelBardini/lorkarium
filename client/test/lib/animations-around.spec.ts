import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenAnimationsAroundSettle } from '@/lib/animations-around';
import { FakeAnimation, runAnimations } from '../support/fake-animation';

function dialogWithArea(): Readonly<{
  dialog: HTMLElement;
  area: HTMLElement;
  aside: HTMLElement;
}> {
  const dialog = document.createElement('div');
  const area = document.createElement('div');
  const aside = document.createElement('div');
  dialog.append(area);
  document.body.append(dialog, aside);
  return { dialog, area, aside };
}

describe('whenAnimationsAroundSettle', () => {
  let stopAnimations: () => void = () => undefined;

  afterEach(() => {
    stopAnimations();
    document.body.replaceChildren();
  });

  it('settles at once in a browser without getAnimations', () => {
    const settle = vi.fn<() => void>();
    whenAnimationsAroundSettle(dialogWithArea().area, settle);
    expect(settle).toHaveBeenCalledOnce();
  });

  it('settles at once when nothing animates around the element', () => {
    const { area, aside } = dialogWithArea();
    stopAnimations = runAnimations([new FakeAnimation(aside)]);
    const settle = vi.fn<() => void>();

    whenAnimationsAroundSettle(area, settle);

    expect(settle).toHaveBeenCalledOnce();
  });

  it('waits for the dialog around the element to finish scaling in', async () => {
    const { dialog, area } = dialogWithArea();
    const scaleIn = new FakeAnimation(dialog);
    stopAnimations = runAnimations([scaleIn]);
    const settle = vi.fn<() => void>();

    whenAnimationsAroundSettle(area, settle);
    await Promise.resolve();
    expect(settle).not.toHaveBeenCalled();

    await scaleIn.finish();
    await vi.waitFor(() => expect(settle).toHaveBeenCalledOnce());
  });

  it('does not wait for an endless animation around the element', () => {
    const { dialog, area } = dialogWithArea();
    stopAnimations = runAnimations([new FakeAnimation(dialog, Infinity)]);
    const settle = vi.fn<() => void>();

    whenAnimationsAroundSettle(area, settle);

    expect(settle).toHaveBeenCalledOnce();
  });

  it('settles no more once the wait is stopped', async () => {
    const { dialog, area } = dialogWithArea();
    const scaleIn = new FakeAnimation(dialog);
    stopAnimations = runAnimations([scaleIn]);
    const settle = vi.fn<() => void>();

    const stop = whenAnimationsAroundSettle(area, settle);
    stop();
    await scaleIn.finish();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(settle).not.toHaveBeenCalled();
  });
});
