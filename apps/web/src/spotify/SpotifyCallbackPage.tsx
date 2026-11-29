import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSpotifyStore } from './spotifyStore';

export function SpotifyCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const handleCallback = useSpotifyStore((s) => s.handleCallback);
  const error = useSpotifyStore((s) => s.error);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const oauthError = searchParams.get('error');

    void handleCallback(code, state, oauthError).then((ok) => {
      if (!active) return;
      setDone(true);
      if (ok) {
        navigate('/settings', { replace: true });
      }
    });

    return () => {
      active = false;
    };
  }, [handleCallback, navigate, searchParams]);

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
      <h1 className="text-lg font-bold">Spotify Connection</h1>
      {!done ? (
        <p className="text-sm text-slate-500">Completing Spotify authorization...</p>
      ) : error ? (
        <>
          <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
          <Link
            to="/settings"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white"
          >
            Back to Settings
          </Link>
        </>
      ) : (
        <p className="text-sm text-emerald-600">Connected! Redirecting to Settings...</p>
      )}
    </div>
  );
}
