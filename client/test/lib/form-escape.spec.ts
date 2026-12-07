import { describe, expect, it } from 'vitest';
import type { KeyboardEvent } from 'react';
import { cancelOnEscape, keepOpenOnChangedForm } from '@/lib/form-escape';

function formWithInput(dirty: boolean): { form: HTMLFormElement; input: HTMLInputElement } {
  const form = document.createElement('form');
  if (dirty) form.dataset.dirty = 'true';
  const input = document.createElement('input');
  form.append(input);
  return { form, input };
}

function reactKey(key: string, form: HTMLFormElement, target: EventTarget) {
  const native = new globalThis.KeyboardEvent('keydown', { key, cancelable: true });
  const event = {
    key,
    target,
    currentTarget: form,
    preventDefault: () => native.preventDefault(),
  } as unknown as KeyboardEvent<HTMLFormElement>;
  return { event, native };
}

describe('cancelOnEscape', () => {
  it('Esc inside the form gives up and stops there', () => {
    const { form, input } = formWithInput(true);
    const { event, native } = reactKey('Escape', form, input);
    let gaveUp = 0;
    cancelOnEscape(event, () => (gaveUp += 1));
    expect(gaveUp).toBe(1);
    expect(native.defaultPrevented).toBe(true);
  });

  it('without a way to give up, Esc goes on', () => {
    const { form, input } = formWithInput(false);
    const { event, native } = reactKey('Escape', form, input);
    cancelOnEscape(event);
    expect(native.defaultPrevented).toBe(false);
  });

  it('Esc from outside the form (a portaled popover) is left alone', () => {
    const { form } = formWithInput(true);
    const { event, native } = reactKey('Escape', form, document.createElement('div'));
    let gaveUp = 0;
    cancelOnEscape(event, () => (gaveUp += 1));
    expect(gaveUp).toBe(0);
    expect(native.defaultPrevented).toBe(false);
  });

  it('another key is left alone', () => {
    const { form, input } = formWithInput(true);
    const { event } = reactKey('Enter', form, input);
    let gaveUp = 0;
    cancelOnEscape(event, () => (gaveUp += 1));
    expect(gaveUp).toBe(0);
  });
});

describe('keepOpenOnChangedForm', () => {
  it.each([
    [true, true],
    [false, false],
  ])('Esc from a form with data-dirty %s keeps the sheet open: %s', (dirty, kept) => {
    const { input } = formWithInput(dirty);
    const event = new globalThis.KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    Object.defineProperty(event, 'target', { value: input });
    keepOpenOnChangedForm(event);
    expect(event.defaultPrevented).toBe(kept);
  });
});
