import { useNavigate, useParams } from 'react-router-dom';
import { FolderPlus, Heart, ListPlus, Music, Pause, Play } from 'lucide-react';
import { LicenseBadge } from '@music/ui';
import { useTrackQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import { formatDuration, formatGenreLabel, formatSourceLabel, type TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

interface TrackPageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function TrackPage({ onAddToPlaylist }: TrackPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const trackQuery = useTrackQuery(id, apiClient);
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  if (trackQuery.isLoading) return <p className="text-sm text-slate-500">Loading track...</p>;
  if (trackQuery.error || !trackQuery.data) {
    return <p className="text-sm text-rose-500">Track not found.</p>;
  }

  const track = trackQuery.data;
  const isCurrent = currentTrack?.id === track.id;
  const isPlaying = isCurrent && (status === 'playing' || status === 'loading');

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="flex h-44 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-200 shadow dark:bg-slate-800">
          {track.coverUrl ? (
            <img src={track.coverUrl} alt={track.title} className="h-full w-full object-cover" />
          ) : (
            <Music className="h-14 w-14 text-slate-400" />
          )}
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold sm:text-3xl">{track.title}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            By{' '}
            <button
              type="button"
              onClick={() => navigate(`/artists/${track.artistId}`)}
              className="font-semibold hover:underline"
            >
              {track.artistName}
            </button>
          </p>
          <p className="text-xs text-slate-500">
            Duration: {formatDuration(track.durationSec)}
            {track.genre ? ` · Genre: ${formatGenreLabel(track.genre)}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => (isCurrent ? togglePlay() : setQueueAndPlay([track], 0))}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleLike(track)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium ${
                isTrackLiked(track.id)
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                  : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              <Heart className={`h-4 w-4 ${isTrackLiked(track.id) ? 'fill-current' : ''}`} />
              <span>{isTrackLiked(track.id) ? 'Liked' : 'Like'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddToPlaylist(track)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Add to Playlist</span>
            </button>
            <button
              type="button"
              onClick={() => addToQueue(track)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ListPlus className="h-4 w-4" />
              <span>Add to Queue</span>
            </button>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="text-sm font-semibold">Attribution &amp; License</h2>
        <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Artist</dt>
            <dd className="font-medium">{track.artistName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Source</dt>
            <dd className="font-medium">{formatSourceLabel(track.source)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-slate-500">License</dt>
            <dd className="mt-1">
              <LicenseBadge
                source={track.source}
                licenseType={track.licenseType}
                licenseUrl={track.licenseUrl}
              />
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
