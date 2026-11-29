import { useState } from 'react';
import { Flag, FolderPlus, Heart, ListPlus, MoreVertical, Music, Pause, Play, X } from 'lucide-react';
import { formatDuration, type TrackSummary } from '@music/utils';
import { useJamStore } from '@music/player';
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const jamState = useJamStore((s) => s.jamState);
  const participantId = useJamStore((s) => s.participantId);

  const isInJam = Boolean(jamState);
  const isHost = Boolean(jamState && participantId === jamState.hostId);
  const isHostOnlyLocked = Boolean(jamState && !isHost && jamState.controlMode === 'HOST_ONLY');
  const isSuggestMode = Boolean(jamState && !isHost && jamState.controlMode === 'SUGGEST');
  const queueLabel = isSuggestMode ? 'Suggest for Jam' : isInJam ? 'Add to Jam queue' : 'Add to queue';
  const playTitle = isHostOnlyLocked
    ? 'Host Only mode: only the host can change tracks'
    : isSuggestMode
      ? `Suggest ${track.title} to Jam host`
      : isPlaying
        ? `Pause ${track.title}`
        : `Play ${track.title}`;

  const reportHref = `/takedown?trackId=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}`;

  return (
    <>
      <div
        onClick={() => {
          if (!isHostOnlyLocked) onPlay(track);
        }}
        aria-disabled={isHostOnlyLocked || undefined}
        title={isHostOnlyLocked ? 'Host Only mode: only the host can change tracks' : undefined}
        className={`group flex items-center gap-2 rounded-xl px-1.5 py-2 transition-colors sm:gap-3 sm:px-3 ${
          isHostOnlyLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
        } ${
          isCurrent
            ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
        }`}
      >
        <button
          type="button"
          disabled={isHostOnlyLocked}
          onClick={(e) => {
            e.stopPropagation();
            if (!isHostOnlyLocked) onPlay(track);
          }}
          aria-label={playTitle}
          title={playTitle}
          className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900"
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
          <div className="min-w-0">
            <p
              className={`truncate text-left text-sm font-semibold ${
                isCurrent ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {track.title}
            </p>
          </div>

          <div className="min-w-0">
            {onSelectArtist ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectArtist(track.artistId);
                }}
                className="block w-full truncate text-left text-xs text-slate-600 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                {track.artistName}
              </button>
            ) : (
              <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                {track.artistName}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center overflow-hidden whitespace-nowrap">
            <LicenseBadge
              source={track.source}
              licenseType={track.licenseType}
              licenseUrl={track.licenseUrl}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0 sm:gap-1.5">
          {onToggleLike && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(track);
              }}
              aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
              aria-pressed={isLiked}
              title={isLiked ? 'Unlike' : 'Like'}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors md:min-h-0 md:min-w-0 md:p-1.5 ${
                isLiked
                  ? 'text-rose-500 hover:bg-rose-500/10'
                  : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
              }`}
            >
              <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
            </button>
          )}

          {/* Desktop inline actions */}
          <div className="hidden items-center gap-1 md:flex">
            {onAddToPlaylist && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddToPlaylist(track);
                }}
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
                disabled={isHostOnlyLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isHostOnlyLocked) onAddToQueue(track);
                }}
                aria-label={`${queueLabel}: ${track.title}`}
                title={isHostOnlyLocked ? 'Host Only mode: only the host can edit the queue' : queueLabel}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <ListPlus className="h-4 w-4" />
              </button>
            )}
            {onReport ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReport(track);
                }}
                aria-label={`Report ${track.title}`}
                title="Report copyright or license issue"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-500/10 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
              >
                <Flag className="h-4 w-4" />
              </button>
            ) : (
              <a
                href={reportHref}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Report ${track.title}`}
                title="Report copyright or license issue"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-500/10 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
              >
                <Flag className="h-4 w-4" />
              </a>
            )}
          </div>

          {/* Mobile overflow trigger */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSheetOpen(true);
            }}
            aria-label={`More actions for ${track.title}`}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700 md:hidden"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          <span className="w-8 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400 sm:w-10">
            {formatDuration(track.durationSec)}
          </span>
        </div>
      </div>

      {/* Mobile Bottom Sheet Overflow Menu */}
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Actions for ${track.title}`}
          onClick={() => setSheetOpen(false)}
          className="fixed inset-0 z-50 flex items-end bg-black/50 md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{track.title}</p>
                <p className="truncate text-xs text-slate-500">{track.artistName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1">
              {onAddToPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    onAddToPlaylist(track);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FolderPlus className="h-4 w-4 text-slate-500" />
                  <span>Add to playlist</span>
                </button>
              )}
              {onAddToQueue && (
                <button
                  type="button"
                  disabled={isHostOnlyLocked}
                  onClick={() => {
                    setSheetOpen(false);
                    if (!isHostOnlyLocked) onAddToQueue(track);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800"
                >
                  <ListPlus className="h-4 w-4 text-slate-500" />
                  <span>{queueLabel}</span>
                </button>
              )}
              {onReport ? (
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    onReport(track);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                >
                  <Flag className="h-4 w-4" />
                  <span>Report copyright or license issue</span>
                </button>
              ) : (
                <a
                  href={reportHref}
                  onClick={() => setSheetOpen(false)}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                >
                  <Flag className="h-4 w-4" />
                  <span>Report copyright or license issue</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
