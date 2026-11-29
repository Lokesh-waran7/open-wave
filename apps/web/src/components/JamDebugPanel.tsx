import { useJamStore, usePlayerStore } from '@music/player';

export function JamDebugPanel() {
  const jamState = useJamStore((s) => s.jamState);
  const connectionStatus = useJamStore((s) => s.connectionStatus);
  const clockOffsetMs = useJamStore((s) => s.clockOffsetMs);
  const rttSamples = useJamStore((s) => s.rttSamples);
  const syncQuality = useJamStore((s) => s.syncQuality);
  const lastDriftMs = useJamStore((s) => s.lastDriftMs);
  const playbackRate = useJamStore((s) => s.playbackRate);
  const expectedPosMs = useJamStore((s) => s.expectedPosMs);
  const lastEventType = useJamStore((s) => s.lastEventType);
  const frameLog = useJamStore((s) => s.frameLog);
  const positionSec = usePlayerStore((s) => s.positionSec);

  if (!jamState) return null;

  return (
    <aside
      aria-label="Jam sync debug panel"
      className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 p-4 font-mono text-xs"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold text-amber-600 dark:text-amber-300">DEV SYNC DEBUG</span>
        <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] uppercase">
          {syncQuality}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        <div>
          <dt className="text-slate-500">Connection</dt>
          <dd>{connectionStatus}</dd>
        </div>
        <div>
          <dt className="text-slate-500">JamState Version</dt>
          <dd>v{jamState.version} {lastEventType ? `(${lastEventType})` : ''}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Clock Offset</dt>
          <dd>{clockOffsetMs} ms</dd>
        </div>
        <div>
          <dt className="text-slate-500">Expected Pos</dt>
          <dd>{Math.round(expectedPosMs)} ms</dd>
        </div>
        <div>
          <dt className="text-slate-500">Actual Pos</dt>
          <dd>{Math.round(positionSec * 1000)} ms</dd>
        </div>
        <div>
          <dt className="text-slate-500">Drift / Rate</dt>
          <dd>{Math.round(lastDriftMs)} ms / {playbackRate.toFixed(3)}x</dd>
        </div>
        <div className="col-span-2 sm:col-span-3">
          <dt className="text-slate-500">RTT Samples (ms)</dt>
          <dd className="truncate">
            {rttSamples.length > 0 ? rttSamples.map((s) => Math.round(s.rttMs)).join(', ') : 'pending...'}
          </dd>
        </div>
        <div className="col-span-2 sm:col-span-3">
          <dt className="text-slate-500">STOMP Frame Log (latest {frameLog.length})</dt>
          <dd className="mt-1 max-h-28 overflow-y-auto rounded bg-black/5 p-2 text-[11px] dark:bg-black/30">
            {frameLog.length === 0 ? (
              <span className="text-slate-400">No frames yet</span>
            ) : (
              frameLog
                .slice()
                .reverse()
                .map((entry) => (
                  <div key={entry.id} className="truncate">
                    <span className={entry.dir === 'OUT' ? 'text-sky-600 dark:text-sky-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      [{entry.dir}]
                    </span>{' '}
                    {entry.destination} — {entry.detail}
                  </div>
                ))
            )}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
