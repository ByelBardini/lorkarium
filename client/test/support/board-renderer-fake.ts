import { cell, type Cell } from '@lorkarium/game-core';
import { act } from '@testing-library/react';
import type { BoardView } from '@/renderer/board-view';
import type { Camera } from '@/renderer/camera';
import type { FogLook } from '@/renderer/pixi-fog-layer';
import type {
  BoardIntent,
  BoardIntentListener,
  BoardMountOptions,
  BoardRenderer,
  CreateBoardRenderer,
  PingMark,
  SpeechBalloon,
} from '@/renderer/board-renderer';

type MountMode = 'resolve' | 'hold' | 'reject';

/** A renderer the test watches: `draws` keeps every view, `zooms` every zoomBy factor, `fits`
 *  counts fitScene, `resets` keeps each resetScene; `emit(intent)` plays the canvas (inside `act`), `lose()` the GPU dropping it;
 *  `mountedCamera` is the camera `mount` got, `cameraNow` what `camera()` answers.
 *
 *  Example: `deps.boardRenderers.latest().emit({ kind: 'cameraChanged', zoom: 1.25 })` */
export class BoardRendererFake implements BoardRenderer {
  readonly draws: BoardView[] = [];
  readonly zooms: number[] = [];
  fits = 0;
  /** What `viewCenterCell()` answers. */
  centerCell: Cell | null = cell(0, 0);
  /** What `camera()` answers. */
  cameraNow: Camera = { offsetX: 0, offsetY: 0, zoom: 1 };
  /** The camera handed to `mount` (`undefined`: none, fit the scene). */
  mountedCamera: Camera | undefined;
  mounted = false;
  destroyed = false;
  private releaseMount: (() => void) | null = null;

  constructor(
    private readonly onIntent: BoardIntentListener,
    private readonly mode: MountMode,
  ) {}

  mount(_host: HTMLElement, options?: BoardMountOptions): Promise<void> {
    this.mountedCamera = options?.camera;
    if (this.mode === 'reject') return Promise.reject(new Error('WebGL unavailable'));
    if (this.mode === 'resolve') return this.markMounted();
    return new Promise((resolve) => {
      this.releaseMount = () => void this.markMounted().then(resolve);
    });
  }

  /** Lets a held `mount` finish, as a slow `Application.init` would. */
  async finishMount(): Promise<void> {
    await act(async () => {
      this.releaseMount?.();
      await Promise.resolve();
    });
  }

  draw(view: BoardView): void {
    this.draws.push(view);
  }

  zoomBy(factor: number): void {
    this.zooms.push(factor);
  }

  fitScene(): void {
    this.fits += 1;
  }

  camera(): Camera {
    return this.cameraNow;
  }

  viewCenterCell(): Cell | null {
    return this.centerCell;
  }

  /** Each cell `centerOn` was asked to bring into view. */
  readonly centered: Cell[] = [];

  centerOn(target: Cell): void {
    this.centered.push(target);
  }

  /** Each ping the board was asked to show, in order. */
  readonly pings: PingMark[] = [];

  showPing(ping: PingMark): void {
    this.pings.push(ping);
  }

  /** Each `showSpeech` call, in order: the grid and the whole list handed over. */
  readonly speeches: Array<Readonly<{ sceneId: string; balloons: readonly SpeechBalloon[] }>> = [];

  showSpeech(sceneId: string, balloons: readonly SpeechBalloon[]): void {
    this.speeches.push({ sceneId, balloons });
  }

  /** Each `resetScene` call, in order: the camera the next grid opens at (`undefined`: fit). */
  readonly resets: Array<Camera | undefined> = [];

  /** What the canvas says while it resets (the real one cancels a drag), outside `act`: the
   *  reset runs inside React's commit. */
  saysOnReset: BoardIntent[] = [];

  resetScene(options?: BoardMountOptions): void {
    this.resets.push(options?.camera);
    for (const intent of this.saysOnReset) this.onIntent(intent);
  }

  /** Each `pause` and `resume`, in order. */
  readonly pauses: Array<'pause' | 'resume'> = [];

  pause(): void {
    this.pauses.push('pause');
  }

  resume(): void {
    this.pauses.push('resume');
  }

  /** The last `setFogLook` (`null`: never called). */
  fogLook: FogLook | null = null;

  setFogLook(look: FogLook): void {
    this.fogLook = look;
  }

  destroy(): void {
    this.destroyed = true;
  }

  emit(intent: BoardIntent): void {
    act(() => this.onIntent(intent));
  }

  /** The WebGL context dropped by the GPU. */
  lose(): void {
    this.emit({ kind: 'boardLost' });
  }

  get lastView(): BoardView | undefined {
    return this.draws.at(-1);
  }

  private async markMounted(): Promise<void> {
    this.mounted = true;
  }
}

/** The `createBoardRenderer` of the tests: keeps every renderer it made, in order.
 *
 *  Example: `const renderers = new BoardRenderersFake(); deps.createBoardRenderer = renderers.create` */
export class BoardRenderersFake {
  readonly made: BoardRendererFake[] = [];
  mountMode: MountMode = 'resolve';
  /** `false`: the renderer chunk fails to download, so nothing is made. */
  loads = true;
  /** Every call to `create`, made or not. */
  calls = 0;

  readonly create: CreateBoardRenderer = async (onIntent) => {
    this.calls += 1;
    if (!this.loads) throw new TypeError('Failed to fetch dynamically imported module');
    const renderer = new BoardRendererFake(onIntent, this.mountMode);
    this.made.push(renderer);
    return renderer;
  };

  get alive(): BoardRendererFake[] {
    return this.made.filter((renderer) => !renderer.destroyed);
  }

  latest(): BoardRendererFake {
    const renderer = this.made.at(-1);
    if (!renderer) throw new Error('no board renderer was created yet');
    return renderer;
  }
}
