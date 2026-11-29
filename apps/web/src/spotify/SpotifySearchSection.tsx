import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Music } from 'lucide-react';
import { SpotifyApiError, searchSpotifyTracks, type SpotifyTrackItem } from './spotifyClient';
import { SpotifyIcon } from './SpotifyIcon';
import { useSpotifyStore } from './spotifyStore';

interface SpotifySearchSectionProps {
  query: string;
}

export function SpotifySearchSection({ query }: SpotifySearchSectionProps) {
  const accessToken = useSpotifyStore((s) => s.accessToken);
  const markUnauthorized = useSpotifyStore((s) => s.markUnauthorized);

  const [items, setItems] = useState<SpotifyTrackItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [rateLimitUntilMs, setRateLimitUntilMs] = useState<number>(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !accessToken) {
      setItems([]);
      setLoading(false);
      return;
    }

    if (Date.now() < rateLimitUntilMs) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorMessage(null);
    setNeedsReconnect(false);

    searchSpotifyTracks(trimmed, accessToken, controller.signal)
      .then((results) => {
        if (controller.signal.aborted) return;
        setItems(results);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof SpotifyApiError) {
          setErrorMessage(err.message);
          if (err.kind === 'unauthorized') {
            setNeedsReconnect(true);
            markUnauthorized(err.message);
          } else if (err.kind === 'rate_limited' && err.retryAfterSec) {
            setRateLimitUntilMs(Date.now() + err.retryAfterSec * 1000);
          }
        } else {
          setErrorMessage('Could not load Spotify results.');
        }
        setItems([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [accessToken, markUnauthorized, query, rateLimitUntilMs]);

  if (!accessToken && !needsReconnect && !errorMessage) {
    return null;
  }

  return (
    <section
      aria-label="From Spotify"
      className="min-w-0 max-w-full space-y-3 rounded-2xl border border-[#1DB954]/30 bg-[#1DB954]/5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SpotifyIcon className="h-5 w-5 shrink-0" />
          <h2 className="text-base font-semibold">From Spotify</h2>
        </div>
        <span className="text-[11px] font-medium text-slate-500">Private beta · Separate from OpenWave</span>
      </div>

      {!query.trim() && (
        <p className="text-xs text-slate-500">Type a search query above to see matching Spotify tracks.</p>
      )}

      {loading && <p className="text-xs text-slate-500">Searching Spotify...</p>}

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
        >
          <span>{errorMessage}</span>
          {needsReconnect && (
            <Link
              to="/settings"
              className="inline-flex min-h-[36px] items-center rounded-lg bg-[#1DB954] px-3 py-1 font-semibold text-white hover:bg-[#1aa34a]"
            >
              Reconnect in Settings
            </Link>
          )}
        </div>
      )}

      {!loading && !errorMessage && query.trim() && items.length === 0 && (
        <p className="text-xs text-slate-500">No Spotify tracks found for &ldquo;{query.trim()}&rdquo;.</p>
      )}

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((track) => (
            <div
              key={track.id}
              className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-white/80 p-2.5 dark:bg-slate-900/80"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                  {track.coverUrl ? (
                    <img src={track.coverUrl} alt={track.name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <Music className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <SpotifyIcon className="h-3.5 w-3.5 shrink-0" />
                    <p className="truncate text-sm font-semibold">{track.name}</p>
                  </div>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                    {track.artists.join(', ')}
                    {track.albumName ? ` · ${track.albumName}` : ''}
                  </p>
                </div>
              </div>

              <a
                href={track.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${track.name} in Spotify`}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#1DB954]/40 bg-[#1DB954]/10 px-3 py-2 text-xs font-semibold text-[#169c46] hover:bg-[#1DB954]/20 dark:text-[#1DB954]"
              >
                <span className="hidden sm:inline">Open in Spotify</span>
                <span className="sm:hidden">Spotify</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
