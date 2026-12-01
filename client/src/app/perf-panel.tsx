import { useEffect, useState } from 'react';
import type { PerfMetric, PerfProbe, PerfSnapshot } from '@/lib/perf-probe';

export type PerfPanelProps = Readonly<{
  probe: PerfProbe;
  /** The clock the per-second counts divide by (`performance.now` in the app). */
  now?: () => number;
  intervalMs?: number;
}>;

const ONE_DECIMAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** The dev-only board panel (`?perf=1`): frames per second, the frame time, what was redrawn
 *  each second, the zoom events and, once measured, the texture memory, the fog sheets baked per
 *  second and the back buffer switch, read from the renderer's probe. Never mounted in production.
 *
 *  Example: `<PerfPanel probe={probe} />` */
export function PerfPanel({
  probe,
  now = () => performance.now(),
  intervalMs = 1000,
}: PerfPanelProps): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<PerfSnapshot>(() => probe.snapshot(now()));
  useEffect(() => {
    const timer = setInterval(() => setSnapshot(probe.snapshot(now())), intervalMs);
    return () => clearInterval(timer);
  }, [probe, now, intervalMs]);
  return (
    <div
      role="status"
      aria-label="Desempenho"
      className="pointer-events-none fixed right-2 bottom-2 z-50 rounded-[4px] border border-border bg-panel/90 px-3 py-2 font-mono text-xs text-foreground"
    >
      <PerfReadout snapshot={snapshot} />
    </div>
  );
}

function PerfReadout({ snapshot }: Readonly<{ snapshot: PerfSnapshot }>): React.JSX.Element {
  const { fps, frameMs, perSecond, gauges } = snapshot;
  const ms = (value: number): string => ONE_DECIMAL.format(value);
  const perS = (metric: PerfMetric): number => Math.round(perSecond[metric]);
  const textureMb = gauges['texture.mb'];
  return (
    <>
      <p>{Math.round(fps)} FPS</p>
      <p>{`quadro p50 ${ms(frameMs.p50)} · p95 ${ms(frameMs.p95)} · máx ${ms(frameMs.max)} ms`}</p>
      <p>
        {`vista ${perS('view.draw')} · tokens ${perS('token.redraw')}` +
          ` · sobreposições ${perS('overlays.draw')} · grade ${perS('grid.draw')} por s`}
      </p>
      <p>{`zoom ${perS('zoom.event')} · faixas ${perS('strip.redraw')} por s`}</p>
      {textureMb === undefined ? null : <p>{`texturas ${ms(textureMb)} MB`}</p>}
      <FogReadout bakes={perS('fog.bake')} backBuffer={gauges['fog.backBuffer']} />
    </>
  );
}

// Shown once the fog was measured: it gauges the back buffer at every sync.
function FogReadout({
  bakes,
  backBuffer,
}: Readonly<{ bakes: number; backBuffer: number | undefined }>): React.JSX.Element | null {
  if (backBuffer === undefined && bakes === 0) return null;
  const switched = backBuffer === 1 ? 'ligado' : 'desligado';
  return (
    <>
      <p>{`névoa · ${bakes} assar/s`}</p>
      {backBuffer === undefined ? null : <p>{`back buffer ${switched}`}</p>}
    </>
  );
}
