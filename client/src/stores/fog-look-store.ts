import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { BoardRenderer } from '@/renderer/board-renderer';
import { readStoredChoice, writeStoredChoice, type ChoiceStorage } from '@/lib/stored-choice';

/** "Névoa leve": whether this browser draws the fog without its fade and color wash (local,
 *  nobody else is affected). */
export type FogLookStore = Readonly<{
  light: boolean;
  toggle: () => void;
}>;

const KEY = 'lorkarium.fogLook';
const CHOICES = ['full', 'light'] as const;

/** Whether the fog is light here, remembered in the browser; off by default, and off when the
 *  stored value is unknown or the storage throws (a weak PC turns it on, nobody else is touched).
 *
 *  Example: `createFogLookStore(window.localStorage).getState().toggle()` */
export function createFogLookStore(storage: ChoiceStorage): StoreApi<FogLookStore> {
  const stored = readStoredChoice(storage, KEY, CHOICES, 'full');
  return createStore<FogLookStore>()((set, get) => ({
    light: stored === 'light',
    toggle: () => {
      const light = !get().light;
      set({ light });
      writeStoredChoice(storage, KEY, light ? 'light' : 'full');
    },
  }));
}

/** React view of "Névoa leve".
 *
 *  Example: `const light = useFogLook(store, (state) => state.light)` */
export function useFogLook<T>(
  store: StoreApi<FogLookStore>,
  selector: (state: FogLookStore) => T,
): T {
  return useStore(store, selector);
}

/** Keeps `renderer` on the look of `store`: now, and on every toggle until it is destroyed (its
 *  `destroy` also stops following, so a board left behind is not kept alive by the store).
 *
 *  Example: `followFogLook(fogLook, createPixiBoardRenderer(onIntent))` */
export function followFogLook<R extends BoardRenderer>(
  store: StoreApi<FogLookStore>,
  renderer: R,
): R {
  const show = (light: boolean): void => renderer.setFogLook({ fade: !light, wash: !light });
  show(store.getState().light);
  const unfollow = store.subscribe(({ light }, before) => {
    if (light !== before.light) show(light);
  });
  const destroy = renderer.destroy.bind(renderer);
  renderer.destroy = () => {
    unfollow();
    destroy();
  };
  return renderer;
}
