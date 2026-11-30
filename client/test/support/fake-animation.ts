import { vi } from 'vitest';

/** A running animation of `target` (an element's own CSS animation, as `getAnimations` lists it)
 *  that finishes when the spec says so; jsdom runs none. */
export class FakeAnimation {
  readonly effect: Readonly<{
    target: Element;
    getComputedTiming: () => Readonly<{ iterations: number }>;
  }>;
  readonly finished: Promise<FakeAnimation>;
  private resolve: (animation: FakeAnimation) => void = () => undefined;

  constructor(target: Element, iterations = 1) {
    this.effect = { target, getComputedTiming: () => ({ iterations }) };
    this.finished = new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  finish(): Promise<FakeAnimation> {
    this.resolve(this);
    return this.finished;
  }
}

/** Makes `document.getAnimations` list `animations` (jsdom has no such method); the returned
 *  function takes it away again. */
export function runAnimations(animations: readonly FakeAnimation[]): () => void {
  const listed = vi.fn(() => [...animations]);
  Object.defineProperty(document, 'getAnimations', { value: listed, configurable: true });
  return () => {
    Reflect.deleteProperty(document, 'getAnimations');
  };
}
