import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ListMusic, Plus, Trash2, User } from 'lucide-react';
import { TrackRow } from '@music/ui';
import { useAuthStore, useHistoryQuery, useLibraryQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import type { TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

interface LibraryPageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function LibraryPage({ onAddToPlaylist }: LibraryPageProps) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const libraryQuery = useLibraryQuery(0, 50, apiClient);
  const historyQuery = useHistoryQuery(0, 20, apiClient);
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [creating, setCreating] = useState(false);

  if (!user) {
    return (
      <div className="max-w-lg space-y-4 rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
        <h1 className="text-2xl font-bold">Your Library</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          You are currently listening in Guest Mode. Sign in to create playlists, follow artists,
          and sync your liked songs and queue across devices.
        </p>
        <div className="flex gap-3">
          <Link to="/login" className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600">
            Log in
          </Link>
          <Link to="/register" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    setCreating(true);
    try {
      await apiClient.createPlaylist({ name: newPlaylistName.trim() });
      setNewPlaylistName('');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      await queryClient.invalidateQueries({ queryKey: ['playlists'] });
    } finally {
      setCreating(false);
    }
  };

  const handleDeletePlaylist = async (id: string) => {
    await apiClient.deletePlaylist(id);
    await queryClient.invalidateQueries({ queryKey: ['library'] });
    await queryClient.invalidateQueries({ queryKey: ['playlists'] });
  };

  const likedTracks = libraryQuery.data?.likedTracks.items ?? [];
  const playlists = libraryQuery.data?.playlists.items ?? [];
  const followedArtists = libraryQuery.data?.followedArtists.items ?? [];
  const historyItems = historyQuery.data?.items ?? [];

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-2xl font-bold">Library</h1>
        <p className="mt-1 text-sm text-slate-500">Signed in as {user.displayName}</p>
      </header>

      {/* Playlists */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Playlists ({playlists.length})</h2>
          <form onSubmit={handleCreatePlaylist} className="flex gap-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name..."
              aria-label="New playlist name"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={creating || !newPlaylistName.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Create</span>
            </button>
          </form>
        </div>

        {playlists.length === 0 ? (
          <p className="text-sm text-slate-500">No playlists yet. Create one above.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 hover:bg-slate-100/70 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <Link to={`/playlists/${pl.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                    <ListMusic className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{pl.name}</p>
                    <p className="text-xs text-slate-500">{pl.trackCount} tracks</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleDeletePlaylist(pl.id)}
                  aria-label={`Delete playlist ${pl.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Liked Songs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Liked Songs ({likedTracks.length})</h2>
          {likedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => setQueueAndPlay(likedTracks, 0)}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Play All
            </button>
          )}
        </div>
        {likedTracks.length === 0 ? (
          <p className="text-sm text-slate-500">No liked tracks yet.</p>
        ) : (
          <div className="space-y-1">
            {likedTracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <TrackRow
                  key={track.id}
                  track={track}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                  isLiked={isTrackLiked(track.id)}
                  onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay(likedTracks, idx))}
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={onAddToPlaylist}
                  onAddToQueue={addToQueue}
                  onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
                  onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Followed Artists */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Followed Artists ({followedArtists.length})</h2>
        {followedArtists.length === 0 ? (
          <p className="text-sm text-slate-500">Not following any artists yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {followedArtists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => navigate(`/artists/${artist.id}`)}
                className="flex items-center gap-3 rounded-xl bg-slate-100/80 p-3 text-left hover:bg-slate-200 dark:bg-slate-800/60 dark:hover:bg-slate-800"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  {artist.avatarUrl ? (
                    <img src={artist.avatarUrl} alt={artist.name} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <span className="truncate text-sm font-semibold">{artist.name}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recently Played */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Recently Played</h2>
        {historyItems.length === 0 ? (
          <p className="text-sm text-slate-500">Listen to a track for 30+ seconds to see it here.</p>
        ) : (
          <div className="space-y-1">
            {historyItems.map((item) => {
              const isCurrent = currentTrack?.id === item.track.id;
              return (
                <TrackRow
                  key={item.id}
                  track={item.track}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                  isLiked={isTrackLiked(item.track.id)}
                  onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay([item.track], 0))}
                  onToggleLike={() => void toggleLike(item.track)}
                  onAddToPlaylist={onAddToPlaylist}
                  onAddToQueue={addToQueue}
                  onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
                  onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
