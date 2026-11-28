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

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
