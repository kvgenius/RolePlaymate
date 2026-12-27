/**
 * Live graphics card memory and load, read from nvidia-smi (which the NVIDIA driver installs). Only NVIDIA
 * cards are read; anywhere else this answers null and the chat screen shows no gauge. Separate from
 * hardware.ts, whose snapshot is read once and cached.
 */
import { execFile } from 'child_process';
import { GpuComponents, GpuStats } from '../shared/types/gpuStats';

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

/** The process listening on a TCP port, from `netstat -ano`. */
export function parseListeningPid(netstat: string, port: number): number | null {
  for (const line of netstat.split(/\r?\n/)) {
    const [protocol, local, remote, ...rest] = line.trim().split(/\s+/);
    // A listening socket has no remote end; the state column's word is translated, so it is not relied on.
    if (protocol !== 'TCP' || !local?.endsWith(`:${port}`) || !remote?.endsWith(':0')) continue;
    const pid = Number(rest.at(-1));
    if (pid > 0) return pid;
  }
  return null;
}

/** typeperf's one-sample CSV of a process's "GPU Process Memory" counters: a row of counter paths, then a row
 * of values. A process can have several instances (one per adapter), which are added up. */
export function parseProcessMemory(csv: string): { onCardBytes: number; heldBytes: number } | null {
  const rows = csv
    .split(/\r?\n/)
    .filter((line) => line.startsWith('"'))
    .map((line) => line.slice(1, -1).split('","'));
  if (rows.length < 2) return null;
  const [header, values] = rows;
  const sum = (counter: string) =>
    header.reduce((total, name, i) => (name.endsWith(`\\${counter}`) ? total + (Number(values[i]) || 0) : total), 0);
  return { onCardBytes: sum('Dedicated Usage'), heldBytes: sum('Total Committed') };
}

function run(file: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 5000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) =>
      resolve(error ? null : String(stdout))
    );
  });
}

async function readVoice(chatterboxHost: string): Promise<GpuComponents['voice']> {
  let url: URL;
  try {
    url = new URL(chatterboxHost);
  } catch {
    return null;
  }
  // Only a server on this machine can be holding this card's memory.
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;
  const up = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(1500) }).then(
    () => true,
    () => false
  );
  if (!up) return null;
  const unknown = { onCardBytes: null, heldBytes: null };
  if (process.platform !== 'win32') return unknown;
  const netstat = await run('netstat.exe', ['-ano', '-p', 'TCP']);
  const pid = netstat ? parseListeningPid(netstat, Number(url.port || 80)) : null;
  if (!pid) return unknown;
  const counters = ['Dedicated Usage', 'Total Committed'].map((name) => `\\GPU Process Memory(pid_${pid}_*)\\${name}`);
  const csv = await run('typeperf.exe', [...counters, '-sc', '1']);
  return (csv && parseProcessMemory(csv)) || unknown;
}

export async function readGpuComponents(
  loadedModels: () => Promise<GpuComponents['models']>,
  chatterboxHost: string
): Promise<GpuComponents> {
  const [models, voice] = await Promise.all([loadedModels().catch(() => []), readVoice(chatterboxHost)]);
  return { models, voice };
}
