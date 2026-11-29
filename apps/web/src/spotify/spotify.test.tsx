import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { generateCodeChallenge, generateCodeVerifier } from './pkce';
import { SpotifyApiError, searchSpotifyTracks } from './spotifyClient';
import { useSpotifyStore } from './spotifyStore';
import { SpotifySettingsSection } from './SpotifySettingsSection';
import { SpotifySearchSection } from './SpotifySearchSection';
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
    expect(screen.getByText(/OAuth access tokens are kept strictly in browser memory only/i)).toBeInTheDocument();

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
