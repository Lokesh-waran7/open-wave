import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { User } from 'lucide-react';
import { AlbumCard, TrackRow } from '@music/ui';
import { useArtistQuery, useAuthStore, useLibraryQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import { formatSourceLabel, type TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

interface ArtistPageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function ArtistPage({ onAddToPlaylist }: ArtistPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const artistQuery = useArtistQuery(id, 0, 30, apiClient);
  const libraryQuery = useLibraryQuery(0, 50, apiClient);
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  if (artistQuery.isLoading) return <p className="text-sm text-slate-500">Loading artist...</p>;
  if (artistQuery.error || !artistQuery.data) {
    return <p className="text-sm text-rose-500">Artist not found.</p>;
  }

  const { artist, tracks, albums } = artistQuery.data;
  const isFollowing = Boolean(
    user && libraryQuery.data?.followedArtists.items.some((a) => a.id === artist.id),
  );

  const handleToggleFollow = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (isFollowing) {
      await apiClient.unfollowArtist(artist.id);
    } else {
      await apiClient.followArtist(artist.id);
    }
    await queryClient.invalidateQueries({ queryKey: ['library'] });
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {artist.avatarUrl ? (
            <img src={artist.avatarUrl} alt={artist.name} className="h-full w-full object-cover" />
          ) : (
            <User className="h-10 w-10 text-slate-400" />
          )}
        </div>
        <div className="flex-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Artist · {formatSourceLabel(artist.source)}
          </span>
          <h1 className="mt-1 text-3xl font-bold">{artist.name}</h1>
          {artist.bio && <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">{artist.bio}</p>}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => void handleToggleFollow()}
              className={`rounded-xl px-4 py-1.5 text-xs font-semibold ${
                isFollowing
                  ? 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                  : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          </div>
        </div>
      </header>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Tracks</h2>
          {tracks.items.length > 0 && (
            <button
              type="button"
              onClick={() => setQueueAndPlay(tracks.items, 0)}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Play All
            </button>
          )}
        </div>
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
                onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
              />
            );
          })}
        </div>
      </section>

      {albums.items.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Albums</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {albums.items.map((album) => (
              <AlbumCard key={album.id} album={album} onSelect={(albumId) => navigate(`/albums/${albumId}`)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
