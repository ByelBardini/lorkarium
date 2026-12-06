import type { Application } from 'pixi.js';
import { blocksBrowserMenu } from './camera-input';

const EDITABLE = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

/** `resizeTo` only listens to the window: a host that changes size on its own (the room settling
 *  after entering) left the canvas stale and "Enquadrar cena" off-center. Returns the disposer.
 *
 *  Example: `disposers.push(followHostSize(host, app))` */
export function followHostSize(host: HTMLElement, app: Application): () => void {
  const observer = new ResizeObserver(() => app.queueResize());
  observer.observe(host);
  return () => observer.disconnect();
}

/** The GPU may drop the WebGL context (driver reset, too much memory): the board then draws
 *  nothing. `preventDefault` tells the browser we handle it; `onLost` rebuilds the board.
 *  Returns the disposer.
 *
 *  Example: `disposers.push(followContextLoss(app.canvas, () => onIntent({ kind: 'boardLost' })))` */
export function followContextLoss(canvas: EventTarget, onLost: () => void): () => void {
  const onContextLost = (event: Event): void => {
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  return () => canvas.removeEventListener('webglcontextlost', onContextLost);
}

/** On the document: the right click that opens our token menu lands on the page, not the canvas.
 *  A text field keeps the browser menu. Returns the disposer.
 *
 *  Example: `disposers.push(holdBackBrowserMenu(host))` */
export function holdBackBrowserMenu(host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const onMenu = (event: MouseEvent): void => {
    const editable = event.target instanceof Element && event.target.closest(EDITABLE) !== null;
    const click = { x: event.clientX, y: event.clientY, editable };
    if (blocksBrowserMenu(click, host.getBoundingClientRect())) event.preventDefault();
  };
  doc.addEventListener('contextmenu', onMenu);
  return () => doc.removeEventListener('contextmenu', onMenu);
}

// What a finger would otherwise do to the page over the board: scroll or zoom it (the canvas),
// select the labels around it or open the long-press callout (the host).
const TOUCH_STYLES: ReadonlyArray<readonly ['host' | 'canvas', string]> = [
  ['canvas', 'touch-action'],
  ['host', 'user-select'],
  ['host', '-webkit-user-select'],
  ['host', '-webkit-touch-callout'],
];

/** A finger on the board is the board's: the browser neither scrolls nor zooms the page under it,
 *  nor selects text or opens its callout on a long press. Returns the disposer, which gives back
 *  the styles there were.
 *
 *  Example: `disposers.push(holdBackBrowserTouch(host, app.canvas))` */
export function holdBackBrowserTouch(host: HTMLElement, canvas: HTMLElement): () => void {
  const targets = { host, canvas };
  const before = TOUCH_STYLES.map(([on, name]) => targets[on].style.getPropertyValue(name));
  for (const [on, name] of TOUCH_STYLES) targets[on].style.setProperty(name, 'none');
  return () => {
    TOUCH_STYLES.forEach(([on, name], index) => {
      targets[on].style.setProperty(name, before[index] ?? '');
    });
  };
}
