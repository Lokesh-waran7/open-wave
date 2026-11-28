import { Flag, FolderPlus, Heart, ListPlus, Music, Pause, Play } from 'lucide-react';
import { formatDuration, type TrackSummary } from '@music/utils';
import { LicenseBadge } from './LicenseBadge';

export interface TrackRowProps {
  track: TrackSummary;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked?: boolean;
  onPlay: (track: TrackSummary) => void;
  onAddToQueue?: (track: TrackSummary) => void;
  onToggleLike?: (track: TrackSummary) => void;
  onAddToPlaylist?: (track: TrackSummary) => void;
  onReport?: (track: TrackSummary) => void;
  onSelectArtist?: (artistId: string) => void;
  onSelectTrack?: (trackId: string) => void;
}

export function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isLiked = false,
  onPlay,
  onAddToQueue,
  onToggleLike,
  onAddToPlaylist,
  onReport,
  onSelectArtist,
  onSelectTrack,
}: TrackRowProps) {
  return (
    <div
      className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
        isCurrent
          ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30'
          : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800"
      >
        {track.coverUrl ? (
          <img
            src={track.coverUrl}
            alt={track.title}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <Music className="h-5 w-5 text-slate-400" aria-hidden="true" />
        )}
        <span
          className={`absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (onSelectTrack ? onSelectTrack(track.id) : onPlay(track))}
            className={`truncate text-left text-sm font-semibold hover:underline ${
              isCurrent ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {track.title}
          </button>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
          {onSelectArtist ? (
            <button
              type="button"
              onClick={() => onSelectArtist(track.artistId)}
              className="truncate hover:text-slate-900 hover:underline dark:hover:text-slate-200"
            >
              {track.artistName}
            </button>
          ) : (
            <span className="truncate">{track.artistName}</span>
          )}
          <span aria-hidden="true">·</span>
          <LicenseBadge
            source={track.source}
            licenseType={track.licenseType}
            licenseUrl={track.licenseUrl}
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {onToggleLike && (
          <button
            type="button"
            onClick={() => onToggleLike(track)}
            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
            aria-pressed={isLiked}
            title={isLiked ? 'Unlike' : 'Like'}
            className={`rounded-lg p-1.5 transition-colors ${
              isLiked
                ? 'text-rose-500 hover:bg-rose-500/10'
                : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
            }`}
          >
            <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
        )}
        {onAddToPlaylist && (
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            aria-label={`Add ${track.title} to playlist`}
            title="Add to playlist"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
        )}
        {onAddToQueue && (
          <button
            type="button"
            onClick={() => onAddToQueue(track)}
            aria-label={`Add ${track.title} to queue`}
            title="Add to queue"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <ListPlus className="h-4 w-4" />
          </button>
        )}
        {onReport ? (
          <button
            type="button"
            onClick={() => onReport(track)}
            aria-label={`Report ${track.title}`}
            title="Report copyright or license issue"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-500/10 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
          >
            <Flag className="h-4 w-4" />
          </button>
        ) : (
          <a
            href={`/takedown?trackId=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}`}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Report ${track.title}`}
            title="Report copyright or license issue"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-500/10 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
          >
            <Flag className="h-4 w-4" />
          </a>
        )}
        <span className="w-10 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {formatDuration(track.durationSec)}
        </span>
      </div>
    </div>
  );
}
