import { useEffect, useState } from 'react';
import { GpuStats } from '../../../shared/types/gpuStats';

/** How much load history the trace shows, in readings. */
const HISTORY = 40;
/** Readings come faster while a reply is being written, which is when they are being watched. */
const BUSY_POLL_MS = 700;
const IDLE_POLL_MS = 3000;
/** Load at or above this counts as the card working. */
const ACTIVE_LOAD = 25;

const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);

/** Live graphics memory and load over the transcript. Renders nothing on a machine with no readable card. */
export default function GpuGauge({ generating }: { generating: boolean }) {
  const [stats, setStats] = useState<GpuStats | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const read = async () => {
      if (!document.hidden) {
        const next = await window.electronAPI.hardware.getGpuStats().catch(() => null);
        if (stopped) return;
        setStats(next);
        if (next) setHistory((past) => [...past, next.loadPercent ?? 0].slice(-HISTORY));
        // No card to read: stop asking.
        else return;
      }
      timer = window.setTimeout(() => void read(), generating ? BUSY_POLL_MS : IDLE_POLL_MS);
    };
    void read();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [generating]);

  if (!stats) return null;

  const used = Math.min(stats.vramUsedBytes / stats.vramTotalBytes, 1);
  const load = stats.loadPercent;
  const active = load !== null && load >= ACTIVE_LOAD;
  // Newest reading at the right-hand edge, however few there are so far.
  const points = history.map((value, i) => `${HISTORY - history.length + i},${19 - (value / 100) * 18}`).join(' ');

  return (
    <div
      className={`gpu-gauge${active ? ' gpu-gauge-active' : ''}${used >= 0.95 ? ' gpu-gauge-full' : ''}`}
      title={`${stats.name}. Memory in use by everything on the card, and how hard it is working right now.`}
    >
      <span className="gpu-gauge-dot" aria-hidden="true" />
      <span className="gpu-gauge-label">GPU</span>
      <svg className="gpu-gauge-trace" viewBox={`0 0 ${HISTORY - 1} 20`} preserveAspectRatio="none" aria-hidden="true">
        {history.length > 1 && <polyline points={points} />}
      </svg>
      <span className="gpu-gauge-load">{load === null ? '' : `${load}%`}</span>
      <span
        className="gpu-gauge-meter"
        role="meter"
        aria-label="Graphics memory in use"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(used * 100)}
      >
        <span className="gpu-gauge-fill" style={{ width: `${used * 100}%` }} />
      </span>
      <span className="gpu-gauge-memory">
        {gib(stats.vramUsedBytes)} / {gib(stats.vramTotalBytes)} GB
      </span>
    </div>
  );
}
