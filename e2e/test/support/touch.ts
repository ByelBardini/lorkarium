import type { BrowserContextOptions, CDPSession, Page } from '@playwright/test';

/** A phone held upright: Chromium with touch and the mobile viewport, as a master opens the table
 *  on the phone. `page.touchscreen.tap` does one finger and no hold, so the gestures go by
 *  `touchOf(page)`.
 *
 *  Example: `const phone = await newPlayerPage(PHONE)` */
export const PHONE: BrowserContextOptions = {
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
};

/** A point on the page, in CSS px. */
export type TouchPoint = Readonly<{ x: number; y: number }>;

/** Fingers on the screen through the CDP (`Input.dispatchTouchEvent`): one touch point per finger,
 *  so two fingers and a held finger are real Pointer Events of `pointerType` "touch". */
export type Touch = Readonly<{
  /** One finger pressed on `from`, moved in `steps` to `to`, lifted. */
  drag: (from: TouchPoint, to: TouchPoint, steps?: number) => Promise<void>;
  /** Two fingers on either side of `center`, `from` px apart, spread (or pinched) to `to` px. */
  pinch: (center: TouchPoint, from: number, to: number, steps?: number) => Promise<void>;
  /** One finger pressed still on `at` for `ms`, then lifted (`'lift'`) or taken by the browser
   *  (`'cancel'`, a `pointercancel` and no tap). */
  hold: (at: TouchPoint, ms: number, end?: HoldEnd) => Promise<void>;
}>;

/** How a held finger ends. The CDP touch skips Chromium's long-press gesture: no `contextmenu`,
 *  and a lift after any hold still taps, which a phone never does after a long press. The board
 *  ignores that tap; a Radix menu opened by the hold closes on it, so end those by `'cancel'`. */
export type HoldEnd = 'lift' | 'cancel';

type Finger = Readonly<{ x: number; y: number; id: number }>;
type TouchType = 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel';

/** The touch screen of `page` (one CDP session per call).
 *
 *  Example: `await (await touchOf(phone)).pinch(center, 80, 240)` */
export async function touchOf(page: Page): Promise<Touch> {
  const cdp = await page.context().newCDPSession(page);
  return {
    drag: (from, to, steps = 12) => dragFinger(cdp, from, to, steps),
    pinch: (center, from, to, steps = 12) => pinchFingers(cdp, center, from, to, steps),
    hold: (at, ms, end = 'lift') => holdFinger(cdp, page, at, ms, end),
  };
}

async function dispatch(cdp: CDPSession, type: TouchType, fingers: readonly Finger[]) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers] });
}

function between(from: TouchPoint, to: TouchPoint, t: number): TouchPoint {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

async function dragFinger(cdp: CDPSession, from: TouchPoint, to: TouchPoint, steps: number) {
  await dispatch(cdp, 'touchStart', [{ ...from, id: 0 }]);
  for (let step = 1; step <= steps; step += 1) {
    await dispatch(cdp, 'touchMove', [{ ...between(from, to, step / steps), id: 0 }]);
  }
  await dispatch(cdp, 'touchEnd', []);
}

function fingersApart(center: TouchPoint, distance: number): readonly Finger[] {
  return [
    { x: center.x - distance / 2, y: center.y, id: 0 },
    { x: center.x + distance / 2, y: center.y, id: 1 },
  ];
}

async function pinchFingers(
  cdp: CDPSession,
  center: TouchPoint,
  from: number,
  to: number,
  steps: number,
) {
  await dispatch(cdp, 'touchStart', fingersApart(center, from));
  for (let step = 1; step <= steps; step += 1) {
    await dispatch(cdp, 'touchMove', fingersApart(center, from + ((to - from) * step) / steps));
  }
  await dispatch(cdp, 'touchEnd', []);
}

async function holdFinger(cdp: CDPSession, page: Page, at: TouchPoint, ms: number, end: HoldEnd) {
  await dispatch(cdp, 'touchStart', [{ ...at, id: 0 }]);
  await page.waitForTimeout(ms);
  await dispatch(cdp, end === 'cancel' ? 'touchCancel' : 'touchEnd', []);
}
