import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useAuthStore, usePlaylistsQuery } from '@music/api-client';
import type { TrackSummary } from '@music/utils';
import { apiClient } from '../api';

interface AddToPlaylistModalProps {
  track: TrackSummary | null;
  onClose: () => void;
}

export function AddToPlaylistModal({ track, onClose }: AddToPlaylistModalProps) {
  const user = useAuthStore((s) => s.user);
  const playlistsQuery = usePlaylistsQuery(0, 50, apiClient);
  const queryClient = useQueryClient();

  const [newName, setNewName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!track) return null;

  const handleAdd = async (playlistId: string, playlistName: string) => {
    setBusy(true);
    try {
      await apiClient.addTrackToPlaylist(playlistId, track.id);
      await queryClient.invalidateQueries({ queryKey: ['playlists'] });
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      await queryClient.invalidateQueries({ queryKey: ['playlist', user?.id, playlistId] });
      setStatusMsg(`Added to "${playlistName}"`);
    } catch {
      setStatusMsg('Could not add track to playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const created = await apiClient.createPlaylist({ name: newName.trim() });
      await apiClient.addTrackToPlaylist(created.id, track.id);
      await queryClient.invalidateQueries({ queryKey: ['playlists'] });
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setNewName('');
      setStatusMsg(`Created "${created.name}" and added track`);
    } catch {
      setStatusMsg('Could not create playlist.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add to playlist"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Add to Playlist</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 truncate text-xs text-slate-500">{track.title} · {track.artistName}</p>

        {!user ? (
          <div className="mt-4 space-y-3 rounded-xl bg-slate-100 p-4 text-sm dark:bg-slate-800/70">
            <p>Sign in to save tracks to playlists and sync across devices.</p>
            <div className="flex gap-2">
              <Link
                to="/login"
                onClick={onClose}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                Log in
              </Link>
              <Link
                to="/register"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleCreateAndAdd} className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New playlist name..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>Create</span>
              </button>
            </form>

            {statusMsg && (
              <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {statusMsg}
              </p>
            )}

            <div className="max-h-56 space-y-1 overflow-y-auto">
              {(playlistsQuery.data?.items ?? []).map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAdd(pl.id, pl.name)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="truncate font-medium">{pl.name}</span>
                  <span className="text-xs text-slate-500">{pl.trackCount} tracks</span>
                </button>
              ))}
              {playlistsQuery.data && playlistsQuery.data.items.length === 0 && (
                <p className="text-xs text-slate-500">No playlists yet. Create one above.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
