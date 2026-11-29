import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiClientError, useAuthStore } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import { apiClient } from '../api';
import { SPOTIFY_BETA_ENABLED } from '../config/spotify';
import type { ThemeMode } from '../theme';

const SpotifySettingsSection = SPOTIFY_BETA_ENABLED
  ? lazy(() => import('../spotify/SpotifySettingsSection').then((m) => ({ default: m.SpotifySettingsSection })))
  : null;

interface SettingsPageProps {
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
}

export function SettingsPage({ theme, onSetTheme }: SettingsPageProps) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const queueLength = usePlayerStore((s) => s.queue.length);
  const clearQueue = usePlayerStore((s) => s.clearQueue);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleting(true);
    try {
      await apiClient.deleteAccount(deletePassword);
      setDeletePassword('');
      navigate('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setDeleteError(err.message);
      } else {
        setDeleteError('Could not delete account.');
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-base font-semibold">Account</h2>
        {user ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Signed in as <strong>{user.displayName}</strong>
            </p>
            <button
              type="button"
              onClick={async () => {
                await apiClient.logout();
                navigate('/');
              }}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Log out
            </button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Listening in Guest Mode.</p>
            <Link
              to="/login"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Log in / Register
            </Link>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-base font-semibold">Appearance</h2>
        <p className="mt-1 text-sm text-slate-500">Choose your preferred color theme.</p>
        <div className="mt-4 flex gap-3">
          {(['dark', 'light'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onSetTheme(option)}
              className={`rounded-xl px-4 py-2 text-sm font-medium capitalize ${
                theme === option
                  ? 'bg-emerald-500 text-white'
                  : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-base font-semibold">Playback &amp; Local Queue</h2>
        <p className="mt-1 text-sm text-slate-500">
          Your playback queue, position, and volume are saved locally in your browser
          {user ? ' and synced to your account.' : ' without an account.'}
        </p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-slate-600 dark:text-slate-300">
            Tracks in queue: <strong>{queueLength}</strong>
          </span>
          <button
            type="button"
            onClick={clearQueue}
            disabled={queueLength === 0}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Clear Queue
          </button>
        </div>
      </section>

      {user && (
        <section className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
          <h2 className="text-base font-semibold text-rose-600 dark:text-rose-400">Delete Account</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Permanently deletes your account, playlists, likes, follows, and saved queue.
            Play history entries are anonymized (user reference removed).
          </p>
          <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
            {deleteError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {deleteError}
              </p>
            )}
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm your password"
              aria-label="Confirm your password to delete account"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={deleting || !deletePassword}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete My Account'}
            </button>
          </form>
        </section>
      )}
      {SpotifySettingsSection && (
        <Suspense fallback={null}>
          <SpotifySettingsSection />
        </Suspense>
      )}
    </div>
  );
}
