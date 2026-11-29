import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search as SearchIcon, User } from 'lucide-react';
import { AlbumCard, TrackRow } from '@music/ui';
import { useSearchQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import type { TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { SPOTIFY_BETA_ENABLED } from '../config/spotify';
import { useLibraryActions } from '../hooks/useLibraryActions';

const SpotifySearchSection = SPOTIFY_BETA_ENABLED
  ? lazy(() => import('../spotify/SpotifySearchSection').then((m) => ({ default: m.SpotifySearchSection })))
  : null;

interface SearchPageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function SearchPage({ onAddToPlaylist }: SearchPageProps) {
  const [input, setInput] = useState('');
  const [debounced, setDebounced] = useState('');
  const [language, setLanguage] = useState<string | undefined>(undefined);
  const [contentType, setContentType] = useState<'MUSIC' | 'SPOKEN_WORD' | undefined>(undefined);
  const navigate = useNavigate();
  const { isTrackLiked, toggleLike } = useLibraryActions();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);

  const searchQuery = useSearchQuery(debounced, 0, 20, apiClient, language, contentType);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const tracks = searchQuery.data?.tracks.items ?? [];
  const artists = searchQuery.data?.artists.items ?? [];
  const albums = searchQuery.data?.albums.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Search</h1>
        <div className="relative mt-3 max-w-xl">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search songs, artists, or albums..."
            aria-label="Search music"
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setLanguage(undefined)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              !language
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            All Languages
          </button>
          <button
            type="button"
            onClick={() => setLanguage(language === 'Tamil' ? undefined : 'Tamil')}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              language === 'Tamil'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Tamil
          </button>
          <span className="mx-1 self-center text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
          {([
            { label: 'All Content', value: undefined },
            { label: 'Music', value: 'MUSIC' },
            { label: 'Spoken Word', value: 'SPOKEN_WORD' },
          ] as const).map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setContentType(opt.value)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                contentType === opt.value
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {!debounced && (
        <p className="text-sm text-slate-500">Type a song title, artist, or album name to search.</p>
      )}

      {debounced && searchQuery.isLoading && (
        <p className="text-sm text-slate-500">Searching for &ldquo;{debounced}&rdquo;...</p>
      )}

      {debounced && searchQuery.error && (
        <p className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400">
          Search failed. Please check that the API is reachable.
        </p>
      )}

      {debounced && searchQuery.data && (
        <div className="space-y-8">
          <section>
            <h2 className="mb-2 text-base font-bold">Tracks ({tracks.length})</h2>
            {tracks.length === 0 ? (
              <p className="text-sm text-slate-500">No matching tracks.</p>
            ) : (
              <div className="space-y-1">
                {tracks.map((track, idx) => {
                  const isCurrent = currentTrack?.id === track.id;
                  return (
                    <TrackRow
                      key={track.id}
                      track={track}
                      isCurrent={isCurrent}
                      isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                      isLiked={isTrackLiked(track.id)}
                      onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay(tracks, idx))}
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

          {SpotifySearchSection && (
            <Suspense fallback={null}>
              <SpotifySearchSection query={debounced} />
            </Suspense>
          )}

          {artists.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Artists ({artists.length})</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {artists.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() => navigate(`/artists/${artist.id}`)}
                    className="flex items-center gap-3 rounded-xl bg-slate-100/80 p-3 text-left hover:bg-slate-200 dark:bg-slate-800/60 dark:hover:bg-slate-800"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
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
            </section>
          )}

          {albums.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Albums ({albums.length})</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {albums.map((album) => (
                  <AlbumCard
                    key={album.id}
                    album={album}
                    onSelect={(albumId) => navigate(`/albums/${albumId}`)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
