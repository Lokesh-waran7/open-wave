import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlbumCard, TrackRow } from '@music/ui';
import { useHomeQuery, useTracksQuery } from '@music/api-client';
import { usePlayerStore } from '@music/player';
import { formatGenreLabel, type TrackSummary } from '@music/utils';
import { apiClient } from '../api';
import { useLibraryActions } from '../hooks/useLibraryActions';

interface HomePageProps {
  onAddToPlaylist: (track: TrackSummary) => void;
}

export function HomePage({ onAddToPlaylist }: HomePageProps) {
  const [selectedGenre, setSelectedGenre] = useState<string | undefined>(undefined);
  const [selectedLanguage, setSelectedLanguage] = useState<string | undefined>(undefined);
  const navigate = useNavigate();
  const { isTrackLiked, toggleLike } = useLibraryActions();

  const homeQuery = useHomeQuery(0, 20, apiClient);
  const genreTracksQuery = useTracksQuery(
    { genre: selectedGenre, language: selectedLanguage, page: 0, size: 20 },
    apiClient,
  );

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const setQueueAndPlay = usePlayerStore((s) => s.setQueueAndPlay);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const isFiltered = Boolean(selectedGenre || selectedLanguage);
  const activeTracks = isFiltered
    ? genreTracksQuery.data?.items ?? []
    : homeQuery.data?.featuredTracks.items ?? [];

  const isLoading = isFiltered ? genreTracksQuery.isLoading : homeQuery.isLoading;
  const error = isFiltered ? genreTracksQuery.error : homeQuery.error;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent p-6 ring-1 ring-emerald-500/20">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Listen Free, No Ads</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
          Stream openly licensed music from independent artists on Jamendo, Audius, and community uploads.
          No account required.
        </p>
      </section>

      {/* Genre & Language Filters */}
      {homeQuery.data && (homeQuery.data.genres.length > 0 || (homeQuery.data.tamilTracks?.items.length ?? 0) > 0) && (
        <section aria-label="Genres" className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedGenre(undefined);
              setSelectedLanguage(undefined);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              !selectedGenre && !selectedLanguage
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setSelectedLanguage(selectedLanguage === 'Tamil' ? undefined : 'Tamil')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedLanguage === 'Tamil'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Tamil
          </button>
          {homeQuery.data.genres.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(selectedGenre === genre ? undefined : genre)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selectedGenre === genre
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {formatGenreLabel(genre)}
            </button>
          ))}
        </section>
      )}

      {/* Tamil Row */}
      {!isFiltered && (homeQuery.data?.tamilTracks?.items.length ?? 0) > 0 && (
        <section aria-label="Tamil">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Tamil</h2>
            <button
              type="button"
              onClick={() => setQueueAndPlay(homeQuery.data!.tamilTracks!.items, 0)}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Play Tamil
            </button>
          </div>
          <div className="space-y-1">
            {homeQuery.data!.tamilTracks!.items.slice(0, 8).map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <TrackRow
                  key={`tamil-${track.id}`}
                  track={track}
                  isCurrent={isCurrent}
                  isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                  isLiked={isTrackLiked(track.id)}
                  onPlay={() =>
                    isCurrent ? togglePlay() : setQueueAndPlay(homeQuery.data!.tamilTracks!.items, idx)
                  }
                  onToggleLike={() => void toggleLike(track)}
                  onAddToPlaylist={onAddToPlaylist}
                  onAddToQueue={addToQueue}
                  onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
                  onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Tracks */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">
            {selectedLanguage && selectedGenre
              ? `${selectedLanguage} · ${formatGenreLabel(selectedGenre)}`
              : selectedLanguage
                ? `${selectedLanguage} Tracks`
                : selectedGenre
                  ? `Genre: ${formatGenreLabel(selectedGenre)}`
                  : 'Featured Tracks'}
          </h2>
          {activeTracks.length > 0 && (
            <button
              type="button"
              onClick={() => setQueueAndPlay(activeTracks, 0)}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Play All
            </button>
          )}
        </div>

        {isLoading && <p className="text-sm text-slate-500">Loading catalog...</p>}
        {error && (
          <p className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400">
            Could not load tracks. Make sure the backend is running on port 8080.
          </p>
        )}
        {!isLoading && !error && activeTracks.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700">
            No tracks found yet. Enable Jamendo or Audius ingestion in <code>.env</code> to populate the catalog.
          </p>
        )}

        <div className="space-y-1">
          {activeTracks.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            return (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={isCurrent}
                isPlaying={isCurrent && (status === 'playing' || status === 'loading')}
                isLiked={isTrackLiked(track.id)}
                onPlay={() => (isCurrent ? togglePlay() : setQueueAndPlay(activeTracks, idx))}
                onToggleLike={() => void toggleLike(track)}
                onAddToPlaylist={onAddToPlaylist}
                onAddToQueue={addToQueue}
                onSelectArtist={(artistId) => navigate(`/artists/${artistId}`)}
                onSelectTrack={(trackId) => navigate(`/tracks/${trackId}`)}
              />
            );
          })}
        </div>
      </section>

      {/* New Releases */}
      {!selectedGenre && homeQuery.data && homeQuery.data.newReleases.items.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">New Releases</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {homeQuery.data.newReleases.items.map((album) => (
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
  );
}
