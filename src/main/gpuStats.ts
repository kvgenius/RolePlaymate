/**
 * Live graphics card memory and load, read from nvidia-smi (which the NVIDIA driver installs). Only NVIDIA
 * cards are read; anywhere else this answers null and the chat screen shows no gauge. Separate from
 * hardware.ts, whose snapshot is read once and cached.
 */
import { execFile } from 'child_process';
import { GpuStats } from '../shared/types/gpuStats';

const MIB = 1024 * 1024;

/** nvidia-smi's `name,memory.used,memory.total,utilization.gpu` CSV. With several cards, the one with the
 * most memory is the one a model runs on. */
export function parseGpuStats(csv: string): GpuStats | null {
  let best: GpuStats | null = null;
  for (const line of csv.split(/\r?\n/)) {
    const parts = line.split(',').map((part) => part.trim());
    if (parts.length < 4) continue;
    const [used, total, load] = parts.slice(-3).map(Number);
    if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) continue;
    if (best && best.vramTotalBytes >= total * MIB) continue;
    best = {
      name: parts.slice(0, -3).join(', '),
      vramUsedBytes: used * MIB,
      vramTotalBytes: total * MIB,
      loadPercent: Number.isFinite(load) ? load : null,
    };
  }
  return best;
}

let inFlight: Promise<GpuStats | null> | null = null;

export function readGpuStats(): Promise<GpuStats | null> {
  // One nvidia-smi at a time, however many callers are polling.
  inFlight ??= new Promise<GpuStats | null>((resolve) => {
    execFile(
      process.platform === 'win32' ? 'nvidia-smi.exe' : 'nvidia-smi',
      ['--query-gpu=name,memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
      { timeout: 2500, windowsHide: true },
      (error, stdout) => resolve(error ? null : parseGpuStats(String(stdout)))
    );
  }).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
