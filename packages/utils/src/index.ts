export type TrackSource = 'LOCAL' | 'JAMENDO' | 'AUDIUS' | 'INTERNET_ARCHIVE' | 'FMA';

export interface TrackSummary {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string | null;
  albumTitle: string | null;
  coverUrl: string | null;
  durationSec: number;
  genre: string | null;
  streamUrl: string;
  bitrate: number | null;
  licenseType: string;
  licenseUrl: string;
  source: TrackSource;
  externalId: string;
  downloadAllowed: boolean;
}

export interface ArtistSummary {
  id: string;
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  source: TrackSource;
  externalId: string;
}

export interface AlbumSummary {
  id: string;
  artistId: string;
  artistName: string;
  title: string;
  coverUrl: string | null;
  releaseDate: string | null;
  source: TrackSource;
  externalId: string;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}

export interface HomeResponse {
  featuredTracks: PagedResponse<TrackSummary>;
  newReleases: PagedResponse<AlbumSummary>;
  genres: string[];
}

export interface SearchResponse {
  query: string;
  tracks: PagedResponse<TrackSummary>;
  artists: PagedResponse<ArtistSummary>;
  albums: PagedResponse<AlbumSummary>;
}

export interface ArtistDetail {
  artist: ArtistSummary;
  tracks: PagedResponse<TrackSummary>;
  albums: PagedResponse<AlbumSummary>;
}

export interface AlbumDetail {
  album: AlbumSummary;
  tracks: PagedResponse<TrackSummary>;
}

export interface ApiErrorPayload {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  validationErrors?: Record<string, string>;
}

export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatSourceLabel(source: TrackSource): string {
  switch (source) {
    case 'JAMENDO':
      return 'Jamendo';
    case 'AUDIUS':
      return 'Audius';
    case 'INTERNET_ARCHIVE':
      return 'Internet Archive';
    case 'FMA':
      return 'Free Music Archive';
    case 'LOCAL':
      return 'Artist Upload';
  }
}
