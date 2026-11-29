import { useSyncExternalStore } from 'react';
import { SPOTIFY_CLIENT_ID, SPOTIFY_REDIRECT_URI } from '../config/spotify';
import { generateCodeChallenge, generateCodeVerifier, generateOAuthState } from './pkce';

const PKCE_VERIFIER_SESSION_KEY = 'openwave_spotify_pkce_verifier';
const PKCE_STATE_SESSION_KEY = 'openwave_spotify_pkce_state';
const WAS_CONNECTED_SESSION_KEY = 'openwave_spotify_was_connected';

export const SPOTIFY_PLAYBACK_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-modify-playback-state',
] as const;

export type SpotifyConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface SpotifyStoreState {
  // Access token is kept strictly in memory only (never localStorage or cookies).
  accessToken: string | null;
  expiresAtMs: number | null;
  grantedScopes: string[];
  isPremium: boolean | null;
  status: SpotifyConnectionStatus;
  error: string | null;
  wasDisconnectedByReload: boolean;
  lastStatusCode: number | null;

  connect: (options?: { forceDialog?: boolean }) => Promise<void>;
  handleCallback: (code: string | null, state: string | null, oauthError: string | null) => Promise<boolean>;
  disconnect: () => void;
  markUnauthorized: (message?: string) => void;
  setIsPremium: (isPremium: boolean | null) => void;
  setLastStatusCode: (code: number | null) => void;
  clearError: () => void;
}

export function hasRequiredPlaybackScopes(grantedScopes: string[]): boolean {
  return SPOTIFY_PLAYBACK_SCOPES.every((scope) => grantedScopes.includes(scope));
}

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(partial: Partial<SpotifyStoreState>) {
  state = { ...state, ...partial };
  notify();
}

let state: SpotifyStoreState = {
  accessToken: null,
  expiresAtMs: null,
  grantedScopes: [],
  isPremium: null,
  status: 'disconnected',
  error: null,
  wasDisconnectedByReload:
    typeof window !== 'undefined' && window.sessionStorage.getItem(WAS_CONNECTED_SESSION_KEY) === '1',
  lastStatusCode: null,

  connect: async (options) => {
    if (!SPOTIFY_CLIENT_ID) {
      setState({
        status: 'error',
        error: 'SPOTIFY_CLIENT_ID is not configured in this build.',
      });
      return;
    }
    if (typeof window !== 'undefined' && window.location.hostname !== '127.0.0.1') {
      setState({
        status: 'error',
        error:
          'OpenWave must be opened at http://127.0.0.1:5173 to connect Spotify (LAN/phone connections are unsupported).',
      });
      return;
    }

    const verifier = generateCodeVerifier(64);
    const challenge = await generateCodeChallenge(verifier);
    const oauthState = generateOAuthState(24);

    sessionStorage.setItem(PKCE_VERIFIER_SESSION_KEY, verifier);
    sessionStorage.setItem(PKCE_STATE_SESSION_KEY, oauthState);

    setState({ status: 'connecting', error: null });

    const params = new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      response_type: 'code',
      redirect_uri: SPOTIFY_REDIRECT_URI,
      code_challenge_method: 'S256',
      code_challenge: challenge,
      state: oauthState,
      scope: SPOTIFY_PLAYBACK_SCOPES.join(' '),
    });
    if (options?.forceDialog) {
      params.set('show_dialog', 'true');
    }

    window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
  },

  handleCallback: async (code, oauthState, oauthError) => {
    const expectedState = sessionStorage.getItem(PKCE_STATE_SESSION_KEY);
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_SESSION_KEY);
    sessionStorage.removeItem(PKCE_STATE_SESSION_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_SESSION_KEY);

    if (oauthError) {
      setState({
        accessToken: null,
        expiresAtMs: null,
        grantedScopes: [],
        isPremium: null,
        status: 'error',
        error:
          oauthError === 'access_denied'
            ? 'Spotify authorization was cancelled.'
            : `Spotify auth error: ${oauthError}`,
      });
      return false;
    }

    if (!code || !verifier || !oauthState || oauthState !== expectedState) {
      setState({
        accessToken: null,
        expiresAtMs: null,
        grantedScopes: [],
        isPremium: null,
        status: 'error',
        error: 'Invalid or expired Spotify authorization state. Please try connecting again.',
      });
      return false;
    }

    if (!SPOTIFY_CLIENT_ID) {
      setState({
        accessToken: null,
        expiresAtMs: null,
        grantedScopes: [],
        isPremium: null,
        status: 'error',
        error: 'SPOTIFY_CLIENT_ID is not configured.',
      });
      return false;
    }

    setState({ status: 'connecting', error: null });

    try {
      const body = new URLSearchParams({
        client_id: SPOTIFY_CLIENT_ID,
        grant_type: 'authorization_code',
        code,
        redirect_uri: SPOTIFY_REDIRECT_URI,
        code_verifier: verifier,
      });

      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!res.ok) {
        const message =
          res.status === 403
            ? 'Spotify beta is limited to invited testers'
            : 'Could not complete Spotify sign-in. Please try again.';
        setState({
          accessToken: null,
          expiresAtMs: null,
          grantedScopes: [],
          isPremium: null,
          status: 'error',
          error: message,
          lastStatusCode: res.status,
        });
        return false;
      }

      const payload = (await res.json()) as {
        access_token?: string;
        expires_in?: number;
        scope?: string;
      };
      if (!payload.access_token) {
        setState({
          accessToken: null,
          expiresAtMs: null,
          grantedScopes: [],
          isPremium: null,
          status: 'error',
          error: 'Spotify did not return an access token.',
          lastStatusCode: res.status,
        });
        return false;
      }

      const grantedScopes = payload.scope
        ? payload.scope.split(/\s+/).filter(Boolean)
        : [...SPOTIFY_PLAYBACK_SCOPES];
      const expiresInMs = (payload.expires_in ?? 3600) * 1000;
      sessionStorage.setItem(WAS_CONNECTED_SESSION_KEY, '1');

      // Check Premium status via /v1/me (non-fatal if unavailable)
      let isPremium: boolean | null = null;
      if (grantedScopes.includes('user-read-private')) {
        try {
          const meRes = await fetch('https://api.spotify.com/v1/me', {
            headers: { Authorization: `Bearer ${payload.access_token}` },
          });
          if (meRes.ok) {
            const me = (await meRes.json()) as { product?: string };
            isPremium = me.product === 'premium';
          }
        } catch {
          // Ignore profile fetch error; SDK account_error will also detect non-Premium
        }
      }

      setState({
        accessToken: payload.access_token,
        expiresAtMs: Date.now() + expiresInMs,
        grantedScopes,
        isPremium,
        status: 'connected',
        error: null,
        wasDisconnectedByReload: false,
        lastStatusCode: res.status,
      });
      return true;
    } catch {
      setState({
        accessToken: null,
        expiresAtMs: null,
        grantedScopes: [],
        isPremium: null,
        status: 'error',
        error: 'Network error while connecting to Spotify.',
      });
      return false;
    }
  },

  disconnect: () => {
    sessionStorage.removeItem(PKCE_STATE_SESSION_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_SESSION_KEY);
    sessionStorage.removeItem(WAS_CONNECTED_SESSION_KEY);
    setState({
      accessToken: null,
      expiresAtMs: null,
      grantedScopes: [],
      isPremium: null,
      status: 'disconnected',
      error: null,
      wasDisconnectedByReload: false,
    });
  },

  markUnauthorized: (message = 'Spotify session expired. Please reconnect in Settings.') => {
    setState({
      accessToken: null,
      expiresAtMs: null,
      grantedScopes: [],
      isPremium: null,
      status: 'error',
      error: message,
      lastStatusCode: 401,
    });
  },

  setIsPremium: (isPremium) => setState({ isPremium }),

  setLastStatusCode: (lastStatusCode) => setState({ lastStatusCode }),

  clearError: () => setState({ error: null }),
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSpotifyStore<T>(selector: (s: SpotifyStoreState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}

useSpotifyStore.getState = () => state;
useSpotifyStore.setState = setState;
