import { describe, expect, it } from 'vitest';
import { createFogLookStore, followFogLook } from '@/stores/fog-look-store';
import { BoardRendererFake } from '../support/board-renderer-fake';
import { StorageFake } from '../support/storage-fake';

describe('createFogLookStore', () => {
  it('the full fog by default ("Névoa leve" off)', () => {
    expect(createFogLookStore(new StorageFake()).getState().light).toBe(false);
  });

  it('turning it on is remembered as light under lorkarium.fogLook', () => {
    const storage = new StorageFake();
    const store = createFogLookStore(storage);

    store.getState().toggle();

    expect(store.getState().light).toBe(true);
    expect(storage.values.get('lorkarium.fogLook')).toBe('light');
  });

  it('a stored light is born on', () => {
    const storage = new StorageFake();
    storage.values.set('lorkarium.fogLook', 'light');

    expect(createFogLookStore(storage).getState().light).toBe(true);
  });

  it('turning it off again is remembered as full', () => {
    const storage = new StorageFake();
    storage.values.set('lorkarium.fogLook', 'light');
    const store = createFogLookStore(storage);

    store.getState().toggle();

    expect(store.getState().light).toBe(false);
    expect(storage.values.get('lorkarium.fogLook')).toBe('full');
  });

  it('an unknown stored value is off', () => {
    const storage = new StorageFake();
    storage.values.set('lorkarium.fogLook', 'maybe');

    expect(createFogLookStore(storage).getState().light).toBe(false);
  });

  it('a storage that throws is off, and the toggle still works in memory', () => {
    const store = createFogLookStore(new StorageFake(true));
    expect(store.getState().light).toBe(false);

    store.getState().toggle();

    expect(store.getState().light).toBe(true);
  });
});

describe('followFogLook', () => {
  function rendererFake(): BoardRendererFake {
    return new BoardRendererFake(() => undefined, 'resolve');
  }

  it('hands the renderer the look stored now: light is no fade and no wash', () => {
    const storage = new StorageFake();
    storage.values.set('lorkarium.fogLook', 'light');
    const renderer = rendererFake();

    followFogLook(createFogLookStore(storage), renderer);

    expect(renderer.fogLook).toEqual({ fade: false, wash: false });
  });

  it('every toggle reaches the renderer; the full look has both on', () => {
    const store = createFogLookStore(new StorageFake());
    const renderer = rendererFake();
    followFogLook(store, renderer);

    store.getState().toggle();
    const light = renderer.fogLook;
    store.getState().toggle();

    expect([light, renderer.fogLook]).toEqual([
      { fade: false, wash: false },
      { fade: true, wash: true },
    ]);
  });

  it('a destroyed renderer is destroyed and hears no toggle after it', () => {
    const store = createFogLookStore(new StorageFake());
    const renderer = followFogLook(store, rendererFake());

    renderer.destroy();
    store.getState().toggle();

    expect(renderer.destroyed).toBe(true);
    expect(renderer.fogLook).toEqual({ fade: true, wash: true });
  });
});
