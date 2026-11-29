export type TrackSource = 'LOCAL' | 'JAMENDO' | 'AUDIUS' | 'INTERNET_ARCHIVE' | 'FMA';
export type ContentType = 'MUSIC' | 'SPOKEN_WORD';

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
  language?: string | null;
  contentType?: ContentType;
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
  tamilTracks?: PagedResponse<TrackSummary>;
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

export function inferLicenseLabel(licenseUrl: string, storedLabel?: string): string {
  const lower = (licenseUrl ?? '').trim().toLowerCase();
  if (lower.includes('/by-nc-nd/') || lower.endsWith('/by-nc-nd')) return 'CC BY-NC-ND';
  if (lower.includes('/by-nc-sa/') || lower.endsWith('/by-nc-sa')) return 'CC BY-NC-SA';
  if (lower.includes('/by-nc/') || lower.endsWith('/by-nc')) return 'CC BY-NC';
  if (lower.includes('/by-nd/') || lower.endsWith('/by-nd')) return 'CC BY-ND';
  if (lower.includes('/by-sa/') || lower.endsWith('/by-sa')) return 'CC BY-SA';
  if (lower.includes('/by/') || lower.endsWith('/by')) return 'CC BY';
  if (lower.includes('/publicdomain/zero/') || lower.includes('/zero/') || lower.includes('/cc0')) return 'CC0';
  if (lower.includes('/publicdomain/mark/') || lower.includes('/licenses/publicdomain')) return 'Public Domain';
  if (storedLabel && storedLabel.trim() !== '' && storedLabel.trim().toLowerCase() !== 'creative commons') {
    return storedLabel.trim();
  }
  return 'License';
}

const GENRE_DISPLAY_NAMES: Record<string, string> = {
  alternativehiphop: 'Alternative Hip-Hop',
  'alternative-hip-hop': 'Alternative Hip-Hop',
  alternativerock: 'Alternative Rock',
  'alternative-rock': 'Alternative Rock',
  bhangra: 'Bhangra',
  bollywood: 'Bollywood',
  carnatic: 'Carnatic',
  chillout: 'Chillout',
  drumandbass: 'Drum & Bass',
  'drum-and-bass': 'Drum & Bass',
  dnb: 'Drum & Bass',
  edm: 'EDM',
  hindi: 'Hindi',
  hindustani: 'Hindustani',
  hiphop: 'Hip-Hop',
  'hip-hop': 'Hip-Hop',
  indian: 'Indian',
  indiepop: 'Indie Pop',
  'indie-pop': 'Indie Pop',
  indierock: 'Indie Rock',
  'indie-rock': 'Indie Rock',
  lofi: 'Lo-Fi',
  'lo-fi': 'Lo-Fi',
  newage: 'New Age',
  'new-age': 'New Age',
  poprock: 'Pop Rock',
  'pop-rock': 'Pop Rock',
  postrock: 'Post-Rock',
  'post-rock': 'Post-Rock',
  rnb: 'R&B',
  'r&b': 'R&B',
  singersongwriter: 'Singer-Songwriter',
  'singer-songwriter': 'Singer-Songwriter',
  sitar: 'Sitar',
  synthpop: 'Synth-Pop',
  'synth-pop': 'Synth-Pop',
  tamil: 'Tamil',
  triphop: 'Trip-Hop',
  'trip-hop': 'Trip-Hop',
  world: 'World',
};

export function formatGenreLabel(genre: string): string {
  const trimmed = genre.trim();
  if (!trimmed) return '';
  const key = trimmed.toLowerCase();
  const mapped = GENRE_DISPLAY_NAMES[key];
  if (mapped) return mapped;

  return trimmed
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export type UserRole = 'LISTENER' | 'ARTIST' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  expiresInSeconds: number;
  refreshToken: string | null;
  user: AuthUser;
}

export interface PlaylistSummary {
  id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  trackCount: number;
  updatedAt: string;
}

export interface PlaylistDetail {
  playlist: PlaylistSummary;
  tracks: TrackSummary[];
}

export interface PlayHistoryItem {
  id: string;
  track: TrackSummary;
  playedAt: string;
  device: string | null;
}

export interface LibraryResponse {
  likedTracks: PagedResponse<TrackSummary>;
  playlists: PagedResponse<PlaylistSummary>;
  followedArtists: PagedResponse<ArtistSummary>;
}

export interface PlayerStateSyncDto {
  queue: TrackSummary[];
  currentIndex: number;
  positionSec: number;
  version: number;
  updatedAt: string;
}

export type JamControlMode = 'HOST_ONLY' | 'EVERYONE' | 'SUGGEST';
export type JamPlaybackStatus = 'PLAYING' | 'PAUSED';

export interface JamParticipant {
  participantId: string;
  displayName: string;
  isHost: boolean;
  isGuest: boolean;
  joinedAt: string;
}

export interface JamSuggestion {
  suggestionId: string;
  track: TrackSummary;
  suggestedByParticipantId: string;
  suggestedByName: string;
  suggestedAt: string;
}

export interface JamQueueItem {
  queueItemId: string;
  track: TrackSummary;
  addedByParticipantId: string;
  addedByName: string;
  addedAt: string;
}

export interface JamState {
  jamId: string;
  code: string;
  version: number;
  trackId: string | null;
  currentTrack: TrackSummary | null;
  queue: JamQueueItem[];
  status: JamPlaybackStatus;
  positionMs: number;
  serverTimeMs: number;
  hostId: string;
  controlMode: JamControlMode;
  participants: JamParticipant[];
  suggestions?: JamSuggestion[];
}

export interface JamSessionResponse {
  code: string;
  sharePath: string;
  participantId: string;
  displayName: string;
  guestToken: string | null;
  state: JamState;
}

export interface JamPreviewResponse {
  code: string;
  status: 'ACTIVE' | 'ENDED';
  hostDisplayName: string;
  participantCount: number;
  currentTrackTitle: string | null;
  currentTrackArtist: string | null;
}

export interface JamEventMessage {
  type: string;
  state: JamState | null;
  participants: JamParticipant[] | null;
  message: string | null;
}
