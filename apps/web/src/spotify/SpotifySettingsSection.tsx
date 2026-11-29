import { SPOTIFY_BETA_ENABLED } from '../config/spotify';
import { SpotifyIcon } from './SpotifyIcon';
import { useSpotifyStore } from './spotifyStore';

export function SpotifySettingsSection() {
  const status = useSpotifyStore((s) => s.status);
  const accessToken = useSpotifyStore((s) => s.accessToken);
  const error = useSpotifyStore((s) => s.error);
  const wasDisconnectedByReload = useSpotifyStore((s) => s.wasDisconnectedByReload);
  const lastStatusCode = useSpotifyStore((s) => s.lastStatusCode);
  const connect = useSpotifyStore((s) => s.connect);
  const disconnect = useSpotifyStore((s) => s.disconnect);

  const isConnected = Boolean(accessToken) && status === 'connected';

  return (
    <section
      aria-label="Spotify private beta"
      className="min-w-0 max-w-full rounded-2xl border border-slate-200 p-5 dark:border-slate-800"
    >
      <div className="flex items-center gap-2">
        <SpotifyIcon className="h-5 w-5 shrink-0" />
        <h2 className="text-base font-semibold">Spotify (private beta)</h2>
      </div>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
        {isConnected
          ? 'Connected to Spotify for this session.'
          : wasDisconnectedByReload
            ? 'Spotify disconnected after reload. Connect again.'
            : 'Connect Spotify to search its catalog.'}{' '}
        Limited to invited testers (Development Mode). Open OpenWave at{' '}
        <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">http://127.0.0.1:5173</code>{' '}
        to connect — connecting from a phone over LAN is unsupported.
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Tokens stay in browser memory only and are never saved to OpenWave&rsquo;s database, cookies, or localStorage.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400"
        >
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">
          Status:{' '}
          <strong className={isConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'}>
            {isConnected ? 'Connected' : status === 'connecting' ? 'Connecting...' : 'Disconnected'}
          </strong>
        </span>

        {isConnected ? (
          <button
            type="button"
            onClick={disconnect}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            disabled={status === 'connecting'}
            onClick={() => void connect()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1DB954] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1aa34a] disabled:opacity-50"
          >
            <SpotifyIcon className="h-4 w-4 text-white" />
            <span>{status === 'connecting' ? 'Connecting...' : 'Connect Spotify'}</span>
          </button>
        )}
      </div>

      {import.meta.env.DEV && (
        <p className="mt-3 font-mono text-[11px] text-slate-500">
          DEV: flag={SPOTIFY_BETA_ENABLED ? 'on' : 'off'} · connected={isConnected ? 'yes' : 'no'} · lastStatus=
          {lastStatusCode ?? 'none'}
        </p>
      )}
    </section>
  );
}
