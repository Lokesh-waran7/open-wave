import {
  ChevronDown,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '@music/utils';
import { useJamStore, usePlayerStore } from '@music/player';
import { LicenseBadge } from './LicenseBadge';

export interface FullPlayerProps {
  open: boolean;
  onClose: () => void;
  onSelectArtist?: (artistId: string) => void;
}

export function FullPlayer({ open, onClose, onSelectArtist }: FullPlayerProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const status = usePlayerStore((s) => s.status);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const lastError = usePlayerStore((s) => s.lastError);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const jamState = useJamStore((s) => s.jamState);
  const participantId = useJamStore((s) => s.participantId);

  if (!open || !currentTrack) return null;

  const jamLocked = Boolean(jamState && participantId !== jamState.hostId && jamState.controlMode !== 'EVERYONE');

  const total = durationSec > 0 ? durationSec : currentTrack.durationSec;
  const isPlaying = status === 'playing' || status === 'loading';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full screen player"
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto overflow-x-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          aria-label="Minimize player"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ChevronDown className="h-5 w-5" />
          <span>Back</span>
        </button>
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Now Playing
        </span>
        <div className="w-16" />
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-8 p-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="flex flex-col items-center">
          <div className="aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-slate-200 shadow-lg dark:bg-slate-800">
            {currentTrack.coverUrl ? (
              <img src={currentTrack.coverUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Music className="h-20 w-20 text-slate-400" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="mt-6 w-full max-w-sm text-center">
            <h2 className="text-xl font-bold">{currentTrack.title}</h2>
            <div className="mt-1">
              {onSelectArtist ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectArtist(currentTrack.artistId);
                    onClose();
                  }}
                  className="text-sm text-slate-600 hover:underline dark:text-slate-300"
                >
                  {currentTrack.artistName}
                </button>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-300">{currentTrack.artistName}</p>
              )}
            </div>
            <div className="mt-2 flex justify-center">
              <LicenseBadge
                source={currentTrack.source}
                licenseType={currentTrack.licenseType}
                licenseUrl={currentTrack.licenseUrl}
              />
            </div>
          </div>

          {lastError && (
            <p className="mt-3 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300">
              {lastError}
            </p>
          )}

          {/* Seek Bar */}
          <div className="mt-6 w-full max-w-sm">
            <input
              type="range"
              aria-label="Seek position"
              min={0}
              max={total || 1}
              value={Math.min(positionSec, total || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <div className="mt-1 flex justify-between text-xs tabular-nums text-slate-500">
              <span>{formatDuration(positionSec)}</span>
              <span>{formatDuration(total)}</span>
            </div>
          </div>

          {/* Primary Controls */}
          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`rounded-full p-2.5 ${
                shuffle
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Shuffle className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={previous}
              aria-label="Previous track"
              className="rounded-full p-2.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800"
            >
              <SkipBack className="h-6 w-6" />
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPlaying ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7" />}
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={() => next(false)}
              aria-label="Next track"
              className="rounded-full p-2.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800"
            >
              <SkipForward className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`rounded-full p-2.5 ${
                repeat !== 'off'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
            </button>
          </div>

          {/* Volume */}
          <div className="mt-5 flex w-full max-w-xs items-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>
        </div>

        {/* Queue */}
        <section aria-label="Playback queue" className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center gap-2">
            <ListMusic className="h-5 w-5 text-emerald-500" />
            <h3 className="text-sm font-semibold">Queue ({queue.length})</h3>
          </div>
          <div className="max-h-96 space-y-1.5 overflow-y-auto">
            {queue.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm ${
                  idx === currentIndex
                    ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setQueueAndPlay(queue, idx)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate">{item.title}</p>
                  <p className="truncate text-xs text-slate-500">{item.artistName}</p>
                </button>
                <button
                  type="button"
                  onClick={() => removeFromQueue(idx)}
                  aria-label={`Remove ${item.title} from queue`}
                  className="rounded p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
