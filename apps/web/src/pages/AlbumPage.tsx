import { useNavigate, useParams } from 'react-router-dom';
import { Disc3 } from 'lucide-react';
import { TrackRow } from '@music/ui';
import { useAlbumQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import type { TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

interface AlbumPageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function AlbumPage({ onAddToPlaylist }: AlbumPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const albumQuery = useAlbumQuery(id, 0, 50, apiClient);
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  if (albumQuery.isLoading) return <p className="text-sm text-slate-500">Loading album...</p>;
  if (albumQuery.error || !albumQuery.data) {
    return <p className="text-sm text-rose-500">Album not found.</p>;
  }

  const { album, tracks } = albumQuery.data;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end">
        <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-200 shadow dark:bg-slate-800">
          {album.coverUrl ? (
            <img src={album.coverUrl} alt={album.title} className="h-full w-full object-cover" />
          ) : (
            <Disc3 className="h-14 w-14 text-slate-400" />
          )}
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Album
          </span>
          <h1 className="mt-1 text-3xl font-bold">{album.title}</h1>
          <button
            type="button"
            onClick={() => navigate(`/artists/${album.artistId}`)}
            className="mt-1 text-sm font-medium text-slate-600 hover:underline dark:text-slate-300"
          >
            {album.artistName}
          </button>
          {tracks.items.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setQueueAndPlay(tracks.items, 0)}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
              >
                Play Album
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="space-y-1">
        {tracks.items.map((track, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          return (
            <TrackRow
              key={track.id}
              track={track}
              isCurrent={isCurrent}
              isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
              isLiked={isTrackLiked(track.id)}
              onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay(tracks.items, idx))}
              onToggleLike={() => void toggleLike(track)}
              onAddToPlaylist={onAddToPlaylist}
              onAddToQueue={addToQueue}
              onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
              onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
            />
          );
        })}
      </div>
    </div>
  );
}
