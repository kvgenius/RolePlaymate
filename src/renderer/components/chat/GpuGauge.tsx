import { useEffect, useState } from 'react';
import { GpuComponents, GpuStats } from '../../../shared/types/gpuStats';

/** How much load history the trace shows, in readings. */
const HISTORY = 40;
/** Readings come faster while a reply is being written, which is when they are being watched. */
const BUSY_POLL_MS = 700;
const IDLE_POLL_MS = 3000;
/** Load at or above this counts as the card working. */
const ACTIVE_LOAD = 25;
/** The breakdown costs a few short-lived helper processes, so it is read less often. */
const COMPONENTS_POLL_MS = 5000;

const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);

/** Live graphics memory and load over the transcript. Renders nothing on a machine with no readable card. */
export default function GpuGauge({ generating }: { generating: boolean }) {
  const [stats, setStats] = useState<GpuStats | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const [components, setComponents] = useState<GpuComponents | null>(null);
  const hasCard = stats !== null;

  useEffect(() => {
    if (!hasCard) return;
    let stopped = false;
    let timer: number | undefined;
    const read = async () => {
      if (!document.hidden) {
        const next = await window.electronAPI.hardware.getGpuComponents().catch(() => null);
        if (stopped) return;
        setComponents(next);
      }
      timer = window.setTimeout(() => void read(), COMPONENTS_POLL_MS);
    };
    void read();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [hasCard, generating]);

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

  // The card's memory, split into what this app's helpers hold and everything else on it.
  const models = components?.models ?? [];
  const isMemoryModel = (name: string) => name.includes('embed');
  const onCard = (memory: boolean) =>
    models.filter((m) => isMemoryModel(m.name) === memory).reduce((sum, m) => sum + m.onCardBytes, 0);
  const chatBytes = onCard(false);
  const voice = components?.voice ?? null;
  const voiceBytes = voice?.onCardBytes ?? 0;
  const otherBytes = Math.max(stats.vramUsedBytes - chatBytes - onCard(true) - voiceBytes, 0);
  const share = (bytes: number) => `${Math.min(bytes / stats.vramTotalBytes, 1) * 100}%`;

  const chatModels = models.filter((m) => !isMemoryModel(m.name));
  const chatSize = chatModels.reduce((sum, m) => sum + m.bytes, 0);
  // Part of a model that is not on the card runs from system memory, many times slower.
  const chatSpilled = chatSize > 0 && chatBytes < chatSize * 0.98;
  const voiceHeld = voice?.heldBytes ?? 0;
  const voiceSpilled = voiceHeld > 0 && voiceBytes < voiceHeld * 0.5;

  return (
    <div
      className={`gpu-gauge${active ? ' gpu-gauge-active' : ''}${used >= 0.95 ? ' gpu-gauge-full' : ''}`}
      title={`${stats.name}. Memory in use by everything on the card, and how hard it is working right now.`}
    >
      <div className="gpu-gauge-row">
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
        <span className="gpu-gauge-fill gpu-gauge-chat" style={{ width: share(chatBytes) }} />
        <span className="gpu-gauge-fill gpu-gauge-voice" style={{ width: share(voiceBytes) }} />
        <span className="gpu-gauge-fill gpu-gauge-other" style={{ width: share(otherBytes + onCard(true)) }} />
      </span>
      <span className="gpu-gauge-memory">
        {gib(stats.vramUsedBytes)} / {gib(stats.vramTotalBytes)} GB
      </span>
      </div>
      {components && (
        <div className="gpu-gauge-row gpu-gauge-legend">
          <span
            className={`gpu-gauge-part gpu-gauge-part-chat${chatSpilled ? ' gpu-gauge-part-spilled' : ''}`}
            title={chatModels.map((m) => `${m.name}: ${gib(m.onCardBytes)} of ${gib(m.bytes)} GB on the card`).join('\n') || 'No model loaded in Ollama.'}
          >
            Chat model {chatModels.length === 0 ? 'not loaded' : chatSpilled ? `${gib(chatBytes)} of ${gib(chatSize)} GB` : `${gib(chatBytes)} GB`}
          </span>
          {onCard(true) > 0 && (
            <span className="gpu-gauge-part gpu-gauge-part-other" title="The small model that looks up memories.">
              Memory model {gib(onCard(true))} GB
            </span>
          )}
          {voice && (
            <span
              className={`gpu-gauge-part gpu-gauge-part-voice${voiceSpilled ? ' gpu-gauge-part-spilled' : ''}`}
              title={
                voiceSpilled
                  ? 'The voice server has been pushed off the card into system memory, so speech will be slow.'
                  : 'Chatterbox, the voice server.'
              }
            >
              Voice{' '}
              {voice.onCardBytes === null
                ? 'on'
                : voiceSpilled
                  ? `${gib(voiceBytes)} of ${gib(voiceHeld)} GB`
                  : `${gib(voiceBytes)} GB`}
            </span>
          )}
          <span className="gpu-gauge-part gpu-gauge-part-other" title="Everything else on the card.">
            Other {gib(otherBytes)} GB
          </span>
        </div>
      )}
    </div>
  );
}
