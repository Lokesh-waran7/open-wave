import { ChevronUp, Music, Pause, Play, SkipForward } from 'lucide-react';
import { formatDuration } from '@music/utils';
import { useJamStore, usePlayerStore } from '@music/player';
import { LicenseBadge } from './LicenseBadge';

export interface MiniPlayerProps {
  onExpand: () => void;
}

export function MiniPlayer({ onExpand }: MiniPlayerProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const lastError = usePlayerStore((s) => s.lastError);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const jamState = useJamStore((s) => s.jamState);
  const participantId = useJamStore((s) => s.participantId);
  const connectionStatus = useJamStore((s) => s.connectionStatus);

  if (!currentTrack) return null;

  const jamLocked = Boolean(jamState && participantId !== jamState.hostId && jamState.controlMode !== 'EVERYONE');

  const total = durationSec > 0 ? durationSec : currentTrack.durationSec;
  const progressPct = total > 0 ? Math.min(100, (positionSec / total) * 100) : 0;
  const isPlaying = jamState ? jamState.status === 'PLAYING' : status === 'playing' || status === 'loading';

  return (
    <div
      role="region"
      aria-label="Mini player"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 md:bottom-0"
    >
      <div className="h-1 w-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full bg-emerald-500 transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {lastError && (
        <div className="bg-amber-500/15 px-4 py-1 text-center text-xs text-amber-700 dark:text-amber-300">
          {lastError}
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={onExpand}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900">
            {currentTrack.coverUrl ? (
              <img src={currentTrack.coverUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
            ) : (
              <Music className="h-5 w-5 text-slate-400" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {currentTrack.title}
            </p>
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="min-w-0 flex-1 truncate">{currentTrack.artistName}</span>
              <span aria-hidden="true" className="shrink-0">·</span>
              <div className="shrink-0">
                <LicenseBadge
                  source={currentTrack.source}
                  licenseType={currentTrack.licenseType}
                  licenseUrl={currentTrack.licenseUrl}
                  compact
                />
              </div>
              {jamState && (
                <span className="inline-flex shrink-0 items-center rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {connectionStatus === 'connected'
                    ? `${jamState.code} · ${jamState.participants.length}`
                    : 'Reconnecting...'}
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-xs tabular-nums text-slate-500 sm:inline">
            {formatDuration(positionSec)} / {formatDuration(total)}
          </span>
          <button
            type="button"
            disabled={jamLocked}
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>
          <button
            type="button"
            disabled={jamLocked}
            onClick={() => next(false)}
            aria-label="Next track"
            className="rounded-full p-2 text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SkipForward className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onExpand}
            aria-label="Open full player"
            className="rounded-full p-2 text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
