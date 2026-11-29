export interface SpotifyTrackItem {
  id: string;
  name: string;
  artists: string[];
  albumName: string;
  coverUrl: string | null;
  externalUrl: string;
  durationMs: number;
}

export type SpotifyErrorKind = 'unauthorized' | 'forbidden' | 'rate_limited' | 'network' | 'unknown';

export class SpotifyApiError extends Error {
  readonly kind: SpotifyErrorKind;
  readonly status: number | null;
  readonly retryAfterSec: number | null;

  constructor(
    kind: SpotifyErrorKind,
    message: string,
    status: number | null = null,
    retryAfterSec: number | null = null,
  ) {
    super(message);
    this.name = 'SpotifyApiError';
    this.kind = kind;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

interface RawSpotifyImage {
  url?: string;
}

interface RawSpotifyArtist {
  name?: string;
}

interface RawSpotifyTrack {
  id?: string;
  name?: string;
  duration_ms?: number;
  artists?: RawSpotifyArtist[];
  album?: {
    name?: string;
    images?: RawSpotifyImage[];
  };
  external_urls?: {
    spotify?: string;
  };
}

interface RawSpotifySearchResponse {
  tracks?: {
    items?: RawSpotifyTrack[];
  };
}

export async function searchSpotifyTracks(
  query: string,
  accessToken: string,
  signal?: AbortSignal,
): Promise<SpotifyTrackItem[]> {
  const trimmed = query.trim();
  if (!trimmed || !accessToken) return [];

  // Spotify Development Mode caps GET /v1/search limit at 10 per type.
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(trimmed)}&type=track&limit=10`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new SpotifyApiError('network', 'Could not reach Spotify. Check your connection and try again.');
  }

  if (response.status === 401) {
    throw new SpotifyApiError(
      'unauthorized',
      'Spotify session expired. Please reconnect in Settings.',
      401,
    );
  }

  if (response.status === 403) {
    throw new SpotifyApiError('forbidden', 'Spotify beta is limited to invited testers', 403);
  }

  if (response.status === 429) {
    const rawRetry = response.headers.get('Retry-After');
    const parsedRetry = rawRetry ? Number.parseInt(rawRetry, 10) : NaN;
    const retryAfterSec = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 5;
    throw new SpotifyApiError(
      'rate_limited',
      `Spotify rate limit reached. Please wait ${retryAfterSec}s before searching again.`,
      429,
      retryAfterSec,
    );
  }

  if (!response.ok) {
    throw new SpotifyApiError('unknown', `Spotify search failed (${response.status})`, response.status);
  }

  const data = (await response.json()) as RawSpotifySearchResponse;
  const rawItems = data.tracks?.items ?? [];

  return rawItems
    .filter((item): item is RawSpotifyTrack & { id: string; name: string } => Boolean(item.id && item.name))
    .map((item) => {
      const images = item.album?.images ?? [];
      const coverUrl = images[images.length - 1]?.url ?? images[0]?.url ?? null;
      return {
        id: item.id,
        name: item.name,
        artists: (item.artists ?? []).map((a) => a.name ?? '').filter(Boolean),
        albumName: item.album?.name ?? '',
        coverUrl,
        externalUrl: item.external_urls?.spotify ?? `https://open.spotify.com/track/${encodeURIComponent(item.id)}`,
        durationMs: item.duration_ms ?? 0,
      };
    });
}

export async function startSpotifyPlaybackOnDevice(
  trackId: string,
  deviceId: string,
  accessToken: string,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(
      `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uris: [`spotify:track:${trackId}`],
        }),
      },
    );
  } catch {
    throw new SpotifyApiError('network', 'Could not reach Spotify playback endpoint.');
  }

  if (response.status === 401) {
    throw new SpotifyApiError('unauthorized', 'Spotify session expired. Please reconnect.', 401);
  }
  if (response.status === 403) {
    throw new SpotifyApiError(
      'forbidden',
      'Spotify Premium or an invited tester account is required for playback.',
      403,
    );
  }
  if (response.status === 429) {
    const rawRetry = response.headers.get('Retry-After');
    const parsedRetry = rawRetry ? Number.parseInt(rawRetry, 10) : NaN;
    const retryAfterSec = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 5;
    throw new SpotifyApiError(
      'rate_limited',
      `Spotify rate limit reached. Please wait ${retryAfterSec}s.`,
      429,
      retryAfterSec,
    );
  }
  if (!response.ok && response.status !== 204) {
    throw new SpotifyApiError('unknown', `Could not start Spotify playback (${response.status}).`, response.status);
  }
}
