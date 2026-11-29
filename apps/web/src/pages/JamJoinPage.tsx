import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Radio, Users } from 'lucide-react';
import { ApiClientError, useAuthStore } from '@music/api-client';
import { useJamStore } from '@music/player';
import type { JamPreviewResponse } from '@music/utils';
import { apiClient, wsUrl } from '../api';

export function JamJoinPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const connectSession = useJamStore((s) => s.connectSession);

  const [preview, setPreview] = useState<JamPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    apiClient
      .getJamPreview(code)
      .then((res) => {
        setPreview(res);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof ApiClientError ? err.message : 'Jam not found');
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code) return;
    setJoining(true);
    setError(null);
    try {
      const session = await apiClient.joinJam(code, {
        displayName: user ? undefined : displayName.trim(),
      });
      const token = session.guestToken ?? accessToken ?? '';
      connectSession(session, token, wsUrl);
      navigate('/jam');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not join Jam');
    } finally {
      setJoining(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading Jam preview...</p>;
  if (error && !preview) {
    return (
      <div className="max-w-md space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6">
        <h1 className="text-lg font-bold text-rose-500">Jam Unavailable</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
      </div>
    );
  }
  if (!preview) return null;

  return (
    <div className="mx-auto max-w-md space-y-6 py-4">
      <div className="rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
        <div className="flex items-center gap-2 text-emerald-500">
          <Radio className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wider">Jam {preview.code}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold">{preview.hostDisplayName}&rsquo;s Jam</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
          <Users className="h-4 w-4" />
          <span>{preview.participantCount} listening</span>
        </p>
        {preview.currentTrackTitle && (
          <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
            Now playing: <strong>{preview.currentTrackTitle}</strong> · {preview.currentTrackArtist}
          </p>
        )}

        <form onSubmit={handleJoin} className="mt-5 space-y-4">
          {error && (
            <p role="alert" className="text-xs text-rose-500">{error}</p>
          )}
          {!user && (
            <div>
              <label htmlFor="join-guest-name" className="block text-xs font-medium text-slate-500">
                Your display name
              </label>
              <input
                id="join-guest-name"
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Sam"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={joining || (!user && displayName.trim().length < 2)}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {joining ? 'Joining...' : 'Join and listen'}
          </button>
        </form>
      </div>
    </div>
  );
}
