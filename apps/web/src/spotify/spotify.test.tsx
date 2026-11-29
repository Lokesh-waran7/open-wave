import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useJamStore, usePlayerStore } from '@music/player';
import { generateCodeChallenge, generateCodeVerifier } from './pkce';
import { SpotifyApiError, searchSpotifyTracks } from './spotifyClient';
import { SPOTIFY_PLAYBACK_SCOPES, useSpotifyStore } from './spotifyStore';
import { resetSpotifyPlayerForTest, useSpotifyPlayerStore } from './spotifyPlayerStore';
import { SpotifySettingsSection } from './SpotifySettingsSection';
import { SpotifySearchSection } from './SpotifySearchSection';
import { SpotifyPlayerBar } from './SpotifyPlayerBar';
import { PrivacyPage } from '../pages/LegalPages';

describe('Spotify PKCE and client (Part 1)', () => {
  beforeEach(() => {
    useSpotifyStore.getState().disconnect();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('generates valid PKCE verifier and SHA-256 base64url challenge', async () => {
    const verifier = generateCodeVerifier(64);
    expect(verifier).toHaveLength(64);
    expect(verifier).toMatch(/^[A-Za-z0-9\-._~]+$/);

    const challengeA = await generateCodeChallenge(verifier);
    const challengeB = await generateCodeChallenge(verifier);
    expect(challengeA).toBe(challengeB);
    expect(challengeA).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(challengeA).not.toContain('=');
  });

  it('maps Spotify search tracks and handles 401, 403, 429 Retry-After, and network errors', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          tracks: {
            items: [
              {
                id: 'sp-1',
                name: 'Ilaiyaraaja Classic',
                duration_ms: 240000,
                artists: [{ name: 'Artist One' }],
                album: { name: 'Album One', images: [{ url: 'https://i.scdn.co/image/1.jpg' }] },
                external_urls: { spotify: 'https://open.spotify.com/track/sp-1' },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const tracks = await searchSpotifyTracks('ilaiyaraaja', 'tok-123');
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.name).toBe('Ilaiyaraaja Classic');
    expect(tracks[0]?.externalUrl).toBe('https://open.spotify.com/track/sp-1');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('limit=10'),
      expect.objectContaining({ headers: { Authorization: 'Bearer tok-123' } }),
    );

    // 401
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    await expect(searchSpotifyTracks('test', 'tok-123')).rejects.toMatchObject({
      kind: 'unauthorized',
      status: 401,
    });

    // 403
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    await expect(searchSpotifyTracks('test', 'tok-123')).rejects.toMatchObject({
      kind: 'forbidden',
      status: 403,
      message: 'Spotify beta is limited to invited testers',
    });

    // 429 with Retry-After
    fetchMock.mockResolvedValueOnce(
      new Response('{}', { status: 429, headers: { 'Retry-After': '12' } }),
    );
    await expect(searchSpotifyTracks('test', 'tok-123')).rejects.toMatchObject({
      kind: 'rate_limited',
      status: 429,
      retryAfterSec: 12,
    });

    // Network failure
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(searchSpotifyTracks('test', 'tok-123')).rejects.toBeInstanceOf(SpotifyApiError);
  });

  it('renders Settings Spotify section, Search From Spotify section, and Privacy note', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          tracks: {
            items: [
              {
                id: 'sp-2',
                name: 'Carnatic Fusion',
                duration_ms: 190000,
                artists: [{ name: 'Trio' }],
                album: { name: 'Live', images: [] },
                external_urls: { spotify: 'https://open.spotify.com/track/sp-2' },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    useSpotifyStore.setState({ accessToken: 'mem-token', status: 'connected', error: null });

    render(
      <MemoryRouter>
        <SpotifySettingsSection />
        <SpotifySearchSection query="carnatic" />
        <PrivacyPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Spotify (private beta)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(screen.getByText(/OAuth access tokens and Spotify metadata stay strictly in browser memory only/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Carnatic Fusion')).toBeInTheDocument();
    });

    const openLink = screen.getByRole('link', { name: 'Open Carnatic Fusion in Spotify' });
    expect(openLink).toHaveAttribute('href', 'https://open.spotify.com/track/sp-2');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(openLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows Connect card when disconnected and reload notice after reload', async () => {
    useSpotifyStore.setState({
      accessToken: null,
      status: 'disconnected',
      wasDisconnectedByReload: false,
      error: null,
    });

    const { rerender } = render(
      <MemoryRouter>
        <SpotifySettingsSection />
        <SpotifySearchSection query="anirudh" />
      </MemoryRouter>,
    );

    expect(screen.getAllByText(/Connect Spotify to search its catalog/i)).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /Connect Spotify/i })).toHaveLength(2);

    act(() => {
      useSpotifyStore.setState({ wasDisconnectedByReload: true });
    });
    rerender(
      <MemoryRouter>
        <SpotifySettingsSection />
        <SpotifySearchSection query="anirudh" />
      </MemoryRouter>,
    );

    expect(screen.getAllByText(/Spotify disconnected after reload\. Connect again\./i)).toHaveLength(2);
  });

  it('still shows Spotify results when connected even if OpenWave search has 0 results', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          tracks: {
            items: [
              {
                id: 'sp-anirudh',
                name: 'Why This Kolaveri Di',
                duration_ms: 260000,
                artists: [{ name: 'Anirudh Ravichander' }],
                album: { name: '3', images: [] },
                external_urls: { spotify: 'https://open.spotify.com/track/sp-anirudh' },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    useSpotifyStore.setState({ accessToken: 'mem-token', status: 'connected', error: null });

    render(
      <MemoryRouter>
        <div>
          <h2>Tracks (0)</h2>
          <p>No matching tracks.</p>
          <SpotifySearchSection query="anirudh" />
        </div>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Why This Kolaveri Di')).toBeInTheDocument();
    });
    expect(screen.getByText('From Spotify')).toBeInTheDocument();
  });
});

describe('Spotify Web Playback SDK (Part 2)', () => {
  beforeEach(() => {
    resetSpotifyPlayerForTest();
    useSpotifyStore.getState().disconnect();
    useJamStore.setState({ jamState: null });
    usePlayerStore.setState({
      mode: 'solo',
      currentTrack: null,
      status: 'idle',
      queue: [],
      currentIndex: -1,
    });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetSpotifyPlayerForTest();
    delete window.Spotify;
    vi.unstubAllGlobals();
  });

  function setupMockSdk() {
    const listeners = new Map<string, (payload: unknown) => void>();
    const pauseSpy = vi.fn().mockResolvedValue(undefined);
    const togglePlaySpy = vi.fn().mockResolvedValue(undefined);
    const seekSpy = vi.fn().mockResolvedValue(undefined);
    const nextSpy = vi.fn().mockResolvedValue(undefined);
    const prevSpy = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, 'requestMediaKeySystemAccess', {
      configurable: true,
      value: vi.fn(),
    });

    class MockSpotifyPlayer {
      connect = vi.fn().mockImplementation(async () => {
        listeners.get('ready')?.({ device_id: 'dev-openwave-1' });
        return true;
      });
      disconnect = vi.fn();
      addListener = vi.fn((event: string, cb: (payload: unknown) => void) => {
        listeners.set(event, cb);
        return true;
      });
      pause = pauseSpy;
      togglePlay = togglePlaySpy;
      seek = seekSpy;
      nextTrack = nextSpy;
      previousTrack = prevSpy;
    }

    window.Spotify = { Player: MockSpotifyPlayer as unknown as NonNullable<Window['Spotify']>['Player'] };
    return { listeners, pauseSpy, togglePlaySpy, seekSpy };
  }

  it('plays track on OpenWave (beta) device, pauses OpenWave, and pauses Spotify when OpenWave or Jam starts', async () => {
    const { pauseSpy } = setupMockSdk();

    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/search')) {
        return new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  id: 'sp-play-1',
                  name: 'Vaseegara',
                  duration_ms: 290000,
                  artists: [{ name: 'Bombay Jayashri' }],
                  album: { name: 'Minnale', images: [{ url: 'https://i.scdn.co/image/m.jpg' }] },
                  external_urls: { spotify: 'https://open.spotify.com/track/sp-play-1' },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/v1/me/player/play')) {
        return new Response(null, { status: 204 });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // OpenWave currently playing
    usePlayerStore.setState({
      currentTrack: {
        id: 'ow-1',
        title: 'OpenWave Track',
        artistId: 'a1',
        artistName: 'OW Artist',
        albumId: null,
        albumTitle: null,
        coverUrl: null,
        durationSec: 180,
        genre: 'Tamil',
        streamUrl: 'https://example.com/ow.mp3',
        bitrate: 192,
        licenseType: 'CC BY',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        source: 'JAMENDO',
        externalId: 'j1',
        downloadAllowed: true,
      },
      status: 'playing',
    });

    useSpotifyStore.setState({
      accessToken: 'tok-premium',
      expiresAtMs: Date.now() + 3600_000,
      grantedScopes: [...SPOTIFY_PLAYBACK_SCOPES],
      isPremium: true,
      status: 'connected',
    });

    render(
      <MemoryRouter>
        <SpotifySearchSection query="vaseegara" />
        <SpotifyPlayerBar />
      </MemoryRouter>,
    );

    const playBtn = await screen.findByRole('button', { name: 'Play Vaseegara on Spotify' });
    fireEvent.click(playBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/v1/me/player/play?device_id=dev-openwave-1'),
        expect.objectContaining({ method: 'PUT' }),
      );
    });

    // OpenWave paused, SpotifyPlayerBar visible
    expect(usePlayerStore.getState().status).toBe('paused');
    expect(screen.getByRole('region', { name: 'Spotify player' })).toBeInTheDocument();

    // Starting OpenWave pauses Spotify
    act(() => {
      usePlayerStore.getState().play();
    });
    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalled();
    });

    // Resume Spotify, then enter a Jam -> pauses Spotify and shows private notice
    act(() => {
      useSpotifyPlayerStore.setState({ isPlaying: true });
      useJamStore.setState({
        jamState: {
          jamId: 'j1',
          code: 'JAM123',
          version: 1,
          trackId: null,
          currentTrack: null,
          queue: [],
          status: 'PAUSED',
          positionMs: 0,
          serverTimeMs: Date.now(),
          hostId: 'h1',
          controlMode: 'EVERYONE',
          participants: [],
        },
      });
    });

    await waitFor(() => {
      expect(useSpotifyPlayerStore.getState().isPlaying).toBe(false);
    });
    expect(screen.getAllByText('Spotify playback is private and not shared in Jams').length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to Open in Spotify when non-Premium or missing playback scopes', async () => {
    setupMockSdk();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  id: 'sp-free-1',
                  name: 'Free Tier Track',
                  duration_ms: 200000,
                  artists: [{ name: 'Artist' }],
                  album: { name: 'Album', images: [] },
                  external_urls: { spotify: 'https://open.spotify.com/track/sp-free-1' },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    // Case 1: missing playback scopes
    useSpotifyStore.setState({
      accessToken: 'tok-no-scopes',
      expiresAtMs: Date.now() + 3600_000,
      grantedScopes: [],
      isPremium: null,
      status: 'connected',
    });

    const { rerender } = render(
      <MemoryRouter>
        <SpotifySearchSection query="free" />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Reconnect Spotify to enable playback')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play Free Tier Track/i })).toBeNull();

    // Case 2: non-Premium
    act(() => {
      useSpotifyStore.setState({
        grantedScopes: [...SPOTIFY_PLAYBACK_SCOPES],
        isPremium: false,
      });
    });
    rerender(
      <MemoryRouter>
        <SpotifySearchSection query="free" />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Spotify Premium is required for in-page playback/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play Free Tier Track/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open Free Tier Track in Spotify' })).toBeInTheDocument();
  });
});
