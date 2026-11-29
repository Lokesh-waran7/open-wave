import { useState } from 'react';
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
  const [queueOpen, setQueueOpen] = useState(false);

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
      {/* Blurred artwork-tinted background */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {currentTrack.coverUrl ? (
          <img
            src={currentTrack.coverUrl}
            alt=""
            className="h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150 dark:opacity-30"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-b from-emerald-500/15 via-slate-100/60 to-white dark:from-emerald-900/30 dark:via-slate-950/90 dark:to-slate-950" />
        )}
        <div className="absolute inset-0 bg-white/60 backdrop-blur-xl dark:bg-slate-950/70" />
      </div>

      <header className="flex shrink-0 items-center justify-between border-b border-slate-200/70 px-3 py-2.5 dark:border-slate-800/70 sm:px-4 sm:py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Minimize player"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium hover:bg-slate-200/60 dark:hover:bg-slate-800/60"
        >
          <ChevronDown className="h-5 w-5" />
          <span>Back</span>
        </button>
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {jamState ? `Jam · ${jamState.code}` : 'Now Playing'}
        </span>
        <button
          type="button"
          onClick={() => setQueueOpen((prev) => !prev)}
          aria-label="Toggle queue"
          aria-expanded={queueOpen}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-200/60 dark:hover:bg-slate-800/60 lg:invisible"
        >
          <ListMusic className="h-4 w-4 text-emerald-500" />
          <span>{queue.length}</span>
        </button>
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-6 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col items-center">
          <div className="aspect-square w-full max-w-[280px] overflow-hidden rounded-3xl bg-gradient-to-br from-slate-200 to-slate-300 shadow-2xl ring-1 ring-black/5 dark:from-slate-800 dark:to-slate-900 dark:ring-white/10 sm:max-w-sm">
            {currentTrack.coverUrl ? (
              <img src={currentTrack.coverUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Music className="h-20 w-20 text-slate-400" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="mt-5 w-full min-w-0 max-w-sm px-1 text-center">
            <h2 className="line-clamp-2 break-words text-lg font-bold leading-snug sm:text-xl">
              {currentTrack.title}
            </h2>
            <div className="mt-1 min-w-0">
              {onSelectArtist ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectArtist(currentTrack.artistId);
                    onClose();
                  }}
                  className="line-clamp-2 max-w-full break-words text-sm text-slate-600 hover:underline dark:text-slate-300"
                >
                  {currentTrack.artistName}
                </button>
              ) : (
                <p className="line-clamp-2 break-words text-sm text-slate-600 dark:text-slate-300">
                  {currentTrack.artistName}
                </p>
              )}
            </div>
            <div className="mt-2.5 flex max-w-full flex-wrap items-center justify-center gap-1.5">
              <LicenseBadge
                source={currentTrack.source}
                licenseType={currentTrack.licenseType}
                licenseUrl={currentTrack.licenseUrl}
              />
            </div>
          </div>

          {lastError && (
            <p className="mt-3 max-w-sm rounded-lg bg-amber-500/15 px-3 py-1.5 text-center text-xs text-amber-700 dark:text-amber-300">
              {lastError}
            </p>
          )}

          {/* Seek Bar */}
          <div className="mt-5 w-full min-w-0 max-w-sm">
            <input
              type="range"
              aria-label="Seek position"
              min={0}
              max={total || 1}
              value={Math.min(positionSec, total || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-emerald-500"
            />
            <div className="mt-1.5 flex justify-between text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
              <span>{formatDuration(positionSec)}</span>
              <span>{formatDuration(total)}</span>
            </div>
          </div>

          {/* Primary Controls */}
          <div className="mt-5 flex max-w-full items-center justify-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2.5 ${
                shuffle
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <Shuffle className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={previous}
              aria-label="Previous track"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2.5 hover:bg-slate-200/60 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800/60"
            >
              <SkipBack className="h-6 w-6" />
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isPlaying ? <Pause className="h-8 w-8" /> : <Play className="ml-0.5 h-8 w-8" />}
            </button>
            <button
              type="button"
              disabled={jamLocked}
              onClick={() => next(false)}
              aria-label="Next track"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2.5 hover:bg-slate-200/60 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800/60"
            >
              <SkipForward className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2.5 ${
                repeat !== 'off'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
            </button>
          </div>

          {/* Volume */}
          <div className="mt-4 flex w-full min-w-0 max-w-xs items-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800/60"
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

        {/* Queue (always visible on lg+, toggled on smaller screens) */}
        <section
          aria-label="Playback queue"
          className={`${queueOpen ? 'block' : 'hidden'} min-w-0 rounded-2xl border border-slate-200/80 bg-white/70 p-4 backdrop-blur dark:border-slate-800/80 dark:bg-slate-900/70 lg:block`}
        >
          <div className="mb-3 flex items-center gap-2">
            <ListMusic className="h-5 w-5 text-emerald-500" />
            <h3 className="text-sm font-semibold">Queue ({queue.length})</h3>
          </div>
          <div className="max-h-96 space-y-1.5 overflow-y-auto">
            {queue.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                className={`flex min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm ${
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
                  className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded p-1 text-slate-400 hover:text-rose-500"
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
