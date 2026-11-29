export const SPOTIFY_BETA_ENABLED: boolean =
  typeof __SPOTIFY_BETA_ENABLED__ !== 'undefined' ? __SPOTIFY_BETA_ENABLED__ : false;

export const SPOTIFY_CLIENT_ID: string =
  typeof __SPOTIFY_CLIENT_ID__ !== 'undefined' ? __SPOTIFY_CLIENT_ID__ : '';

export const SPOTIFY_REDIRECT_URI = 'http://127.0.0.1:5173/spotify/callback';
