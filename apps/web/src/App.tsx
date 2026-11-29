import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PlayerStateSyncDto, TrackSummary } from '@music/utils';
import { SPOTIFY_BETA_ENABLED } from './config/spotify';

const SpotifyCallbackPage = SPOTIFY_BETA_ENABLED
  ? lazy(() => import('./spotify/SpotifyCallbackPage').then((m) => ({ default: m.SpotifyCallbackPage })))
  : null;
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { Layout } from './components/Layout';
import { usePlaybackSync } from './hooks/usePlaybackSync';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { ArtistPage } from './pages/ArtistPage';
import { AlbumPage } from './pages/AlbumPage';
import { TrackPage } from './pages/TrackPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistDetailPage } from './pages/PlaylistDetailPage';
import { JamPage } from './pages/JamPage';
import { JamJoinPage } from './pages/JamJoinPage';
import { SettingsPage } from './pages/SettingsPage';
import { PrivacyPage, TakedownPage, TermsPage } from './pages/LegalPages';
import { applyTheme, getInitialTheme, type ThemeMode } from './theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppShell() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [playlistModalTrack, setPlaylistModalTrack] = useState<TrackSummary | null>(null);
  const [resumePrompt, setResumePrompt] = useState<PlayerStateSyncDto | null>(null);

  const sync = usePlaybackSync(resumePrompt, setResumePrompt);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return (
    <BrowserRouter>
      <Layout
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        resumePrompt={sync.resumePrompt}
        onAcceptResume={sync.acceptResumePrompt}
        onDismissResume={sync.dismissResumePrompt}
      >
        <Routes>
          <Route path="/" element={<HomePage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/search" element={<SearchPage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/artists/:id" element={<ArtistPage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/albums/:id" element={<AlbumPage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/tracks/:id" element={<TrackPage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/library" element={<LibraryPage onAddToPlaylist={setPlaylistModalTrack} />} />
          <Route path="/playlists/:id" element={<PlaylistDetailPage />} />
          <Route path="/jam" element={<JamPage />} />
          <Route path="/jam/:code" element={<JamJoinPage />} />
          <Route path="/settings" element={<SettingsPage theme={theme} onSetTheme={setTheme} />} />
          <Route path="/legal/terms" element={<TermsPage />} />
          <Route path="/legal/privacy" element={<PrivacyPage />} />
          <Route path="/legal/takedown" element={<TakedownPage />} />
          {SpotifyCallbackPage && (
            <Route
              path="/spotify/callback"
              element={
                <Suspense fallback={null}>
                  <SpotifyCallbackPage />
                </Suspense>
              }
            />
          )}
        </Routes>
      </Layout>
      <AddToPlaylistModal
        track={playlistModalTrack}
        onClose={() => setPlaylistModalTrack(null)}
      />
    </BrowserRouter>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShell />
    </QueryClientProvider>
  );
}
