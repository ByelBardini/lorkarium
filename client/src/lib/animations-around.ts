/** Calls `settle` once the animations running on `element` or on an element around it have
 *  finished: at once when none runs (or the browser lacks `getAnimations`). An endless one is not
 *  waited for. The returned function stops the wait. A size read while a dialog still scales in
 *  comes out small, and stays so: a transform fires no resize.
 *
 *  Example: `useLayoutEffect(() => whenAnimationsAroundSettle(ref.current, () => setSettled(true)), [])` */
export function whenAnimationsAroundSettle(
  element: Element | null,
  settle: () => void,
): () => void {
  const running = element ? animationsAround(element) : [];
  if (running.length === 0) {
    settle();
    return () => undefined;
  }
  let waiting = true;
  void Promise.allSettled(running.map(({ finished }) => finished)).then(() => {
    if (waiting) settle();
  });
  return () => {
    waiting = false;
  };
}

function animationsAround(element: Element): Animation[] {
  const page = element.ownerDocument;
  if (typeof page.getAnimations !== 'function') return [];
  return page.getAnimations().filter((animation) => wrapsElement(animation, element));
}

function wrapsElement(animation: Animation, element: Element): boolean {
  const effect = animation.effect;
  if (!effect || !('target' in effect)) return false;
  if (effect.getComputedTiming().iterations === Infinity) return false;
  const target = (effect as KeyframeEffect).target;
  return target !== null && target.contains(element);
}
