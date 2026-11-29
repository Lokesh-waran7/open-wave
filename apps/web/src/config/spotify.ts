export const SPOTIFY_BETA_ENABLED: boolean =
  typeof __SPOTIFY_BETA_ENABLED__ !== 'undefined' ? __SPOTIFY_BETA_ENABLED__ : false;

export const SPOTIFY_CLIENT_ID: string =
  typeof __SPOTIFY_CLIENT_ID__ !== 'undefined' ? __SPOTIFY_CLIENT_ID__ : '';

export function isSpotifyOriginAllowed(): boolean {
  if (typeof window === 'undefined') return true;
  return window.location.protocol === 'https:' || window.location.hostname === '127.0.0.1';
}

export function getSpotifyRedirectUri(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    return `${window.location.origin}/spotify/callback`;
  }
  return 'http://127.0.0.1:5173/spotify/callback';
}
