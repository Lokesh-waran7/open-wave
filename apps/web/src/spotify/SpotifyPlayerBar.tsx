import { ExternalLink, Music, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { formatDuration } from '@music/utils';
import { useJamStore } from '@music/player';
import { SpotifyIcon } from './SpotifyIcon';
import { useSpotifyPlayerStore } from './spotifyPlayerStore';

export function SpotifyPlayerBar() {
  const activeTrack = useSpotifyPlayerStore((s) => s.activeTrack);
  const isPlaying = useSpotifyPlayerStore((s) => s.isPlaying);
  const positionMs = useSpotifyPlayerStore((s) => s.positionMs);
  const durationMs = useSpotifyPlayerStore((s) => s.durationMs);
  const canNext = useSpotifyPlayerStore((s) => s.canNext);
  const canPrevious = useSpotifyPlayerStore((s) => s.canPrevious);
  const error = useSpotifyPlayerStore((s) => s.error);
  const togglePlay = useSpotifyPlayerStore((s) => s.togglePlay);
  const seek = useSpotifyPlayerStore((s) => s.seek);
  const nextTrack = useSpotifyPlayerStore((s) => s.nextTrack);
  const previousTrack = useSpotifyPlayerStore((s) => s.previousTrack);
  const stopAndClose = useSpotifyPlayerStore((s) => s.stopAndClose);
  const jamState = useJamStore((s) => s.jamState);

  if (!activeTrack) return null;

  const totalSec = Math.floor((durationMs || activeTrack.durationMs || 0) / 1000);
  const posSec = Math.floor(positionMs / 1000);

  return (
    <div
      role="region"
      aria-label="Spotify player"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-[#1DB954]/30 bg-white/95 backdrop-blur dark:bg-slate-950/95 md:bottom-0"
    >
      {jamState && (
        <div className="bg-slate-100 px-3 py-1 text-center text-[11px] font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
          Spotify playback is private and not shared in Jams
        </div>
      )}

      {error && (
        <div className="bg-amber-500/15 px-3 py-1 text-center text-xs text-amber-800 dark:text-amber-200">
          {error}
        </div>
      )}

      <div className="mx-auto flex max-w-7xl min-w-0 items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
            {activeTrack.coverUrl ? (
              <img src={activeTrack.coverUrl} alt={activeTrack.name} className="h-full w-full object-cover" />
            ) : (
              <Music className="h-5 w-5 text-slate-400" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <SpotifyIcon className="h-3.5 w-3.5 shrink-0" />
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {activeTrack.name}
              </p>
            </div>
            <p className="truncate text-xs text-slate-600 dark:text-slate-400">
              {activeTrack.artists.join(', ')}
              {activeTrack.albumName ? ` · ${activeTrack.albumName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {canPrevious && (
            <button
              type="button"
              onClick={() => void previousTrack()}
              aria-label="Spotify previous track"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <SkipBack className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause Spotify' : 'Play Spotify'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-white hover:bg-[#1aa34a]"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          {canNext && (
            <button
              type="button"
              onClick={() => void nextTrack()}
              aria-label="Spotify next track"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          )}
          <a
            href={activeTrack.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${activeTrack.name} in Spotify`}
            title="Open in Spotify"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#169c46] hover:bg-[#1DB954]/10 dark:text-[#1DB954]"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={stopAndClose}
            aria-label="Close Spotify player"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 pb-2 sm:px-4">
        <span className="text-[10px] tabular-nums text-slate-500">{formatDuration(posSec)}</span>
        <input
          type="range"
          aria-label="Spotify seek position"
          min={0}
          max={durationMs || activeTrack.durationMs || 1}
          value={Math.min(positionMs, durationMs || activeTrack.durationMs || 1)}
          onChange={(e) => void seek(Number(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer accent-[#1DB954]"
        />
        <span className="text-[10px] tabular-nums text-slate-500">{formatDuration(totalSec)}</span>
      </div>
    </div>
  );
}
