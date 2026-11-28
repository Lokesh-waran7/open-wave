import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MiniPlayer, TrackRow } from '@music/ui';
import { MusicApiClient, useAuthStore } from '@music/api-client';
import { useGuestLikesStore, usePlayerStore } from '@music/player';
import { formatGenreLabel, inferLicenseLabel, type TrackSummary } from '@music/utils';
import { LoginPage } from './pages/LoginPage';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { workboxConfig } from './pwaConfig';

const sampleTrack: TrackSummary = {
  id: 'track-1',
  title: 'Solar Drift',
  artistId: 'artist-1',
  artistName: 'Free Sound Collective',
  albumId: null,
  albumTitle: null,
  coverUrl: null,
  durationSec: 215,
  genre: 'electronic',
  streamUrl: 'https://cdn.example.com/solar.mp3',
  bitrate: 192,
  licenseType: 'CC BY-SA',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  source: 'JAMENDO',
  externalId: 'jam-1',
  downloadAllowed: true,
};

describe('Phase 2 UI components', () => {
  beforeEach(() => {
    usePlayerStore.setState({
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      status: 'idle',
      positionSec: 0,
      durationSec: 0,
    });
  });

  it('TrackRow renders artist, source, and clickable license link', () => {
    const onPlay = vi.fn();
    render(
      <TrackRow
        track={sampleTrack}
        isCurrent={false}
        isPlaying={false}
        onPlay={onPlay}
      />,
    );

    expect(screen.getByText('Solar Drift')).toBeInTheDocument();
    expect(screen.getByText('Free Sound Collective')).toBeInTheDocument();
    expect(screen.getByText('Jamendo')).toBeInTheDocument();

    const licenseLink = screen.getByRole('link', { name: /CC BY-SA/i });
    expect(licenseLink).toHaveAttribute('href', sampleTrack.licenseUrl);
    expect(screen.getByRole('link', { name: /Report Solar Drift/i })).toHaveAttribute(
      'href',
      expect.stringContaining('/takedown?trackId='),
    );

    fireEvent.click(screen.getByRole('button', { name: /Play Solar Drift/i }));
    expect(onPlay).toHaveBeenCalledWith(sampleTrack);
  });

  it('MiniPlayer renders active track and toggles play state', () => {
    usePlayerStore.getState().setQueueAndPlay([sampleTrack], 0);
    usePlayerStore.getState().setStatus('playing');

    const onExpand = vi.fn();
    render(<MiniPlayer onExpand={onExpand} />);

    expect(screen.getByRole('region', { name: /Mini player/i })).toBeInTheDocument();
    expect(screen.getByText('Solar Drift')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(usePlayerStore.getState().status).toBe('paused');
  });

  it('SettingsPage switches between dark and light themes', () => {
    const onSetTheme = vi.fn();
    render(
      <MemoryRouter>
        <SettingsPage theme="dark" onSetTheme={onSetTheme} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'light' }));
    expect(onSetTheme).toHaveBeenCalledWith('light');
  });

  it('maps Creative Commons license URLs and falls back to License', () => {
    expect(inferLicenseLabel('https://creativecommons.org/licenses/by-nc-sa/4.0/', 'Creative Commons')).toBe('CC BY-NC-SA');
    expect(inferLicenseLabel('https://creativecommons.org/publicdomain/zero/1.0/')).toBe('CC0');
    expect(inferLicenseLabel('https://example.com/unknown-license', 'Creative Commons')).toBe('License');
  });

  it('formats known genre tags and capitalizes unknown tags', () => {
    expect(formatGenreLabel('alternativehiphop')).toBe('Alternative Hip-Hop');
    expect(formatGenreLabel('newage')).toBe('New Age');
    expect(formatGenreLabel('rnb')).toBe('R&B');
    expect(formatGenreLabel('singersongwriter')).toBe('Singer-Songwriter');
    expect(formatGenreLabel('chill-ambient_beats')).toBe('Chill Ambient Beats');
  });

  it('service worker config never caches audio streams or /api/ responses', () => {
    expect(workboxConfig.runtimeCaching).toEqual([]);
    const denylist = workboxConfig.navigateFallbackDenylist ?? [];
    expect(denylist.some((re) => re.test('/api/v1/home'))).toBe(true);
    expect(denylist.some((re) => re.test('/ws'))).toBe(true);
  });

  it('single-flight refresh coalesces concurrent refresh calls into one request', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'new-jwt',
          expiresInSeconds: 900,
          refreshToken: null,
          user: { id: 'u1', email: 'a@b.com', displayName: 'A', role: 'LISTENER' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const client = new MusicApiClient({ baseUrl: '/api/v1', clientType: 'web' });
    const [r1, r2, r3] = await Promise.all([client.refresh(), client.refresh(), client.refresh()]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(r1?.accessToken).toBe('new-jwt');
    expect(r2?.accessToken).toBe('new-jwt');
    expect(r3?.accessToken).toBe('new-jwt');
    vi.unstubAllGlobals();
  });

  it('guest likes store toggles and LibraryPage shows guest prompt when logged out', () => {
    useAuthStore.getState().clearSession();
    useGuestLikesStore.getState().clearLikes();

    const liked = useGuestLikesStore.getState().toggleLike('t-1');
    expect(liked).toBe(true);
    expect(useGuestLikesStore.getState().likedTrackIds).toEqual(['t-1']);

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <LibraryPage onAddToPlaylist={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText(/Guest Mode/i)).toBeInTheDocument();

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
