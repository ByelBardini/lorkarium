import type { KeyboardEvent } from 'react';

// Esc from a popover of the form (the icon list) is the popover's: it is portaled, so its keys
// still bubble here through React but not through the DOM.
/** Esc inside the form calls `giveUp`; without one, Esc goes on to whoever holds the form.
 *
 *  Example: `<form onKeyDown={(event) => cancelOnEscape(event, dirty ? reset : undefined)}>` */
export function cancelOnEscape(event: KeyboardEvent<HTMLFormElement>, giveUp?: () => void): void {
  if (event.key !== 'Escape' || !giveUp) return;
  if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
  event.preventDefault();
  giveUp();
}

// Radix hears Esc on the document before React: the form's preventDefault comes too late, so the
// sheet itself declines to close while the form holds a change (the form then resets it).
/** The `onEscapeKeyDown` of a sheet whose form marks a change with `data-dirty`.
 *
 *  Example: `<SheetContent onEscapeKeyDown={keepOpenOnChangedForm}>` */
export function keepOpenOnChangedForm(event: globalThis.KeyboardEvent): void {
  if (event.target instanceof Element && event.target.closest('form[data-dirty]')) {
    event.preventDefault();
  }
}
