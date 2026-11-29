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
    <div className="space-y-6 sm:space-y-8">
      <section className="rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent p-4 ring-1 ring-emerald-500/20 sm:p-6">
        <h1 className="text-xl font-bold tracking-tight sm:text-3xl">Listen Free, No Ads</h1>
        <p className="mt-1 max-w-2xl text-xs text-slate-600 dark:text-slate-300 sm:mt-1.5 sm:text-sm">
          Stream openly licensed music from Jamendo and Internet Archive. No account required.
        </p>
      </section>

      {/* Genre & Language Filters */}
      {homeQuery.data && (homeQuery.data.genres.length > 0 || (homeQuery.data.tamilTracks?.items.length ?? 0) > 0) && (
        <section aria-label="Genres" className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedGenre(undefined);
              setSelectedLanguage(undefined);
            }}
            className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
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
            className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedLanguage === 'Tamil'
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Tamil
          </button>
          {homeQuery.data.genres
            .filter((g) => g.toLowerCase() !== 'tamil')
            .map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(selectedGenre === genre ? undefined : genre)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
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
          <div className="flex gap-3 overflow-x-auto pb-2 snap-x md:grid md:grid-cols-2 md:gap-2 md:overflow-visible md:pb-0">
            {homeQuery.data!.tamilTracks!.items.slice(0, 8).map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <div key={`tamil-${track.id}`} className="w-[300px] shrink-0 snap-start md:w-auto">
                  <TrackRow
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
                </div>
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
      {!isFiltered && homeQuery.data && homeQuery.data.newReleases.items.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">New Releases</h2>
          <div className="flex gap-3 overflow-x-auto pb-2 snap-x md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:pb-0 lg:grid-cols-5">
            {homeQuery.data.newReleases.items.map((album) => (
              <div key={album.id} className="w-36 shrink-0 snap-start md:w-auto">
                <AlbumCard
                  album={album}
                  onSelect={(albumId) => navigate(`/albums/${albumId}`)}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
