import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { TrackRow } from '@music/ui';
import { useAuthStore, usePlaylistQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

export function PlaylistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const playlistQuery = usePlaylistQuery(id, apiClient);
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const [renaming, setRenaming] = useState(false);
  const [nameInput, setNameInput] = useState('');

  if (playlistQuery.isLoading) return <p className="text-sm text-slate-500">Loading playlist...</p>;
  if (playlistQuery.error || !playlistQuery.data) {
    return <p className="text-sm text-rose-500">Playlist not found.</p>;
  }

  const { playlist, tracks } = playlistQuery.data;

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['playlist', user?.id, playlist.id] });
    await queryClient.invalidateQueries({ queryKey: ['playlists'] });
    await queryClient.invalidateQueries({ queryKey: ['library'] });
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    await apiClient.updatePlaylist(playlist.id, {
      name: nameInput.trim(),
      description: playlist.description ?? undefined,
      isPublic: playlist.isPublic,
    });
    setRenaming(false);
    await invalidate();
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= tracks.length) return;
    const reordered = [...tracks];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(target, 0, moved);
    await apiClient.reorderPlaylistTracks(
      playlist.id,
      reordered.map((t) => t.id),
    );
    await invalidate();
  };

  const handleRemove = async (trackId: string) => {
    await apiClient.removeTrackFromPlaylist(playlist.id, trackId);
    await invalidate();
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          Playlist · {tracks.length} tracks
        </span>
        {renaming ? (
          <form onSubmit={handleRename} className="flex max-w-md gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button type="submit" className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white">
              Save
            </button>
            <button type="button" onClick={() => setRenaming(false)} className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700">
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold">{playlist.name}</h1>
            <button
              type="button"
              onClick={() => {
                setNameInput(playlist.name);
                setRenaming(true);
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Rename
            </button>
          </div>
        )}

        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => setQueueAndPlay(tracks, 0)}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
          >
            Play All
          </button>
        )}
      </header>

      {tracks.length === 0 ? (
        <p className="text-sm text-slate-500">This playlist is empty. Add tracks from Home or Search.</p>
      ) : (
        <div className="space-y-1">
          {tracks.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            return (
              <div key={track.id} className="flex items-center gap-2">
                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label={`Move ${track.title} up`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tracks.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label={`Move ${track.title} down`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <TrackRow
                    track={track}
                    isCurrent={isCurrent}
                    isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                    isLiked={isTrackLiked(track.id)}
                    onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay(tracks, idx))}
                    onToggleLike={() => void toggleLike(track)}
                    onAddToQueue={addToQueue}
                    onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
                    onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemove(track.id)}
                  aria-label={`Remove ${track.title} from playlist`}
                  className="rounded-lg p-2 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
