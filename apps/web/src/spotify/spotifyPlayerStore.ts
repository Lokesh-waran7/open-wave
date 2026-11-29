import { useSyncExternalStore } from 'react';
import { useJamStore, usePlayerStore } from '@music/player';
import { SpotifyApiError, startSpotifyPlaybackOnDevice, type SpotifyTrackItem } from './spotifyClient';
import { hasRequiredPlaybackScopes, useSpotifyStore } from './spotifyStore';

export interface SpotifySdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (payload: unknown) => void): boolean;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  previousTrack(): Promise<void>;
  nextTrack(): Promise<void>;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifySdkPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

export function isSpotifyBrowserSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  if (isMobile) return false;
  return 'requestMediaKeySystemAccess' in navigator;
}

export interface SpotifyPlayerState {
  sdkStatus: 'idle' | 'loading' | 'ready' | 'unsupported' | 'error';
  deviceId: string | null;
  activeTrack: SpotifyTrackItem | null;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  canNext: boolean;
  canPrevious: boolean;
  fallbackReason: string | null;
  error: string | null;

  ensureSdkReady: () => void;
  playTrack: (track: SpotifyTrackItem) => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  nextTrack: () => Promise<void>;
  previousTrack: () => Promise<void>;
  stopAndClose: () => void;
}

let sdkPlayer: SpotifySdkPlayer | null = null;
let sdkScriptInjected = false;
let progressTimer: ReturnType<typeof setInterval> | null = null;

const listeners = new Set<() => void>();
function notify() {
  for (const listener of listeners) listener();
}

function setState(partial: Partial<SpotifyPlayerState>) {
  state = { ...state, ...partial };
  notify();
}

function clearProgressTimer() {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
}

function startProgressTimer() {
  clearProgressTimer();
  progressTimer = setInterval(() => {
    if (state.isPlaying && state.durationMs > 0) {
      setState({ positionMs: Math.min(state.durationMs, state.positionMs + 500) });
    }
  }, 500);
}

function initSdkPlayer() {
  if (sdkPlayer || !window.Spotify?.Player) return;

  const player = new window.Spotify.Player({
    name: 'OpenWave (beta)',
    getOAuthToken: (cb) => {
      const token = useSpotifyStore.getState().accessToken;
      if (token) cb(token);
    },
    volume: 0.8,
  });

  player.addListener('ready', (payload) => {
    const data = payload as { device_id?: string };
    setState({
      sdkStatus: 'ready',
      deviceId: data.device_id ?? null,
      fallbackReason: null,
      error: null,
    });
  });

  player.addListener('not_ready', () => {
    setState({ sdkStatus: 'loading', deviceId: null });
  });

  player.addListener('initialization_error', () => {
    setState({
      sdkStatus: 'unsupported',
      fallbackReason: 'Your browser cannot initialize the Spotify Web Playback SDK. Use Open in Spotify.',
    });
  });

  player.addListener('authentication_error', () => {
    useSpotifyStore.getState().markUnauthorized('Spotify session expired. Please reconnect.');
    setState({ sdkStatus: 'idle', deviceId: null, isPlaying: false });
    clearProgressTimer();
  });

  player.addListener('account_error', () => {
    useSpotifyStore.getState().setIsPremium(false);
    setState({
      sdkStatus: 'error',
      fallbackReason: 'Spotify Premium is required for in-page playback. Use Open in Spotify.',
      isPlaying: false,
    });
    clearProgressTimer();
  });

  player.addListener('playback_error', (payload) => {
    const data = payload as { message?: string };
    const msg = data.message ?? 'Spotify playback error.';
    const autoplayHint = msg.toLowerCase().includes('autoplay')
      ? 'Autoplay was blocked by your browser. Click Play again or Open in Spotify.'
      : msg;
    setState({ error: autoplayHint });
  });

  player.addListener('player_state_changed', (payload) => {
    const sdkState = payload as {
      paused?: boolean;
      position?: number;
      duration?: number;
      track_window?: {
        current_track?: {
          id?: string;
          name?: string;
          artists?: Array<{ name?: string }>;
          album?: { name?: string; images?: Array<{ url?: string }> };
        };
        next_tracks?: unknown[];
        previous_tracks?: unknown[];
      };
    } | null;

    if (!sdkState) return;
    const isPlaying = !sdkState.paused;
    if (isPlaying) {
      // Mutual exclusion: pause OpenWave audio when Spotify plays
      usePlayerStore.getState().pause();
    }
    const ct = sdkState.track_window?.current_track;
    const updatedTrack: SpotifyTrackItem | null = ct?.id && ct?.name
      ? {
          id: ct.id,
          name: ct.name,
          artists: (ct.artists ?? []).map((a) => a.name ?? '').filter(Boolean),
          albumName: ct.album?.name ?? '',
          coverUrl: ct.album?.images?.[0]?.url ?? state.activeTrack?.coverUrl ?? null,
          externalUrl: `https://open.spotify.com/track/${encodeURIComponent(ct.id)}`,
          durationMs: sdkState.duration ?? state.durationMs,
        }
      : state.activeTrack;

    setState({
      activeTrack: updatedTrack,
      isPlaying,
      positionMs: sdkState.position ?? state.positionMs,
      durationMs: sdkState.duration ?? state.durationMs,
      canNext: (sdkState.track_window?.next_tracks?.length ?? 0) > 0,
      canPrevious: (sdkState.track_window?.previous_tracks?.length ?? 0) > 0,
    });

    if (isPlaying) {
      startProgressTimer();
    } else {
      clearProgressTimer();
    }
  });

  sdkPlayer = player;
  void player.connect();
}

let state: SpotifyPlayerState = {
  sdkStatus: 'idle',
  deviceId: null,
  activeTrack: null,
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  canNext: false,
  canPrevious: false,
  fallbackReason: null,
  error: null,

  ensureSdkReady: () => {
    const sp = useSpotifyStore.getState();
    if (!sp.accessToken || !hasRequiredPlaybackScopes(sp.grantedScopes)) {
      return;
    }
    if (sp.isPremium === false) {
      setState({
        sdkStatus: 'error',
        fallbackReason: 'Spotify Premium is required for in-page playback. Use Open in Spotify.',
      });
      return;
    }
    if (!isSpotifyBrowserSupported()) {
      setState({
        sdkStatus: 'unsupported',
        fallbackReason: 'In-page Spotify playback is supported on desktop browsers only. Use Open in Spotify.',
      });
      return;
    }
    if (sdkPlayer) return;

    if (window.Spotify?.Player) {
      setState({ sdkStatus: 'loading', fallbackReason: null });
      initSdkPlayer();
      return;
    }

    if (!sdkScriptInjected && typeof document !== 'undefined') {
      sdkScriptInjected = true;
      setState({ sdkStatus: 'loading', fallbackReason: null });
      window.onSpotifyWebPlaybackSDKReady = () => {
        initSdkPlayer();
      };
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => {
        setState({
          sdkStatus: 'error',
          fallbackReason: 'Could not load Spotify Web Playback SDK. Use Open in Spotify.',
        });
      };
      document.body.appendChild(script);
    }
  },

  playTrack: async (track) => {
    const sp = useSpotifyStore.getState();
    if (!sp.accessToken || (sp.expiresAtMs && Date.now() >= sp.expiresAtMs)) {
      sp.markUnauthorized('Spotify session expired. Please reconnect.');
      return;
    }
    if (!state.deviceId) {
      setState({ error: 'Spotify player device is not ready yet.' });
      return;
    }

    // Pause OpenWave audio before starting Spotify
    usePlayerStore.getState().pause();
    setState({ error: null, activeTrack: track, durationMs: track.durationMs, positionMs: 0 });

    try {
      await startSpotifyPlaybackOnDevice(track.id, state.deviceId, sp.accessToken);
      sp.setLastStatusCode(204);
      setState({ isPlaying: true });
      startProgressTimer();
    } catch (err) {
      setState({ isPlaying: false });
      clearProgressTimer();
      if (err instanceof SpotifyApiError) {
        sp.setLastStatusCode(err.status);
        if (err.kind === 'unauthorized') {
          sp.markUnauthorized(err.message);
        } else if (err.kind === 'forbidden') {
          sp.setIsPremium(false);
          setState({ fallbackReason: err.message });
        } else {
          setState({ error: err.message });
        }
      } else {
        setState({ error: 'Could not start Spotify playback.' });
      }
    }
  },

  togglePlay: async () => {
    if (!sdkPlayer) return;
    if (!state.isPlaying) {
      usePlayerStore.getState().pause();
    }
    await sdkPlayer.togglePlay();
  },

  pause: async () => {
    clearProgressTimer();
    setState({ isPlaying: false });
    if (sdkPlayer) {
      await sdkPlayer.pause();
    }
  },

  seek: async (positionMs) => {
    setState({ positionMs });
    if (sdkPlayer) {
      await sdkPlayer.seek(positionMs);
    }
  },

  nextTrack: async () => {
    if (sdkPlayer && state.canNext) {
      await sdkPlayer.nextTrack();
    }
  },

  previousTrack: async () => {
    if (sdkPlayer && state.canPrevious) {
      await sdkPlayer.previousTrack();
    }
  },

  stopAndClose: () => {
    clearProgressTimer();
    if (sdkPlayer) {
      void sdkPlayer.pause();
    }
    setState({
      activeTrack: null,
      isPlaying: false,
      positionMs: 0,
      durationMs: 0,
      error: null,
    });
  },
};

// Mutual exclusion: pause Spotify when OpenWave starts playing or when user enters a Jam.
usePlayerStore.subscribe((playerState) => {
  if ((playerState.status === 'playing' || playerState.status === 'loading') && state.isPlaying) {
    void state.pause();
  }
});

useJamStore.subscribe((jamStoreState) => {
  if (jamStoreState.jamState && state.isPlaying) {
    void state.pause();
  }
});

export function resetSpotifyPlayerForTest() {
  clearProgressTimer();
  if (sdkPlayer) {
    sdkPlayer.disconnect();
    sdkPlayer = null;
  }
  sdkScriptInjected = false;
  setState({
    sdkStatus: 'idle',
    deviceId: null,
    activeTrack: null,
    isPlaying: false,
    positionMs: 0,
    durationMs: 0,
    canNext: false,
    canPrevious: false,
    fallbackReason: null,
    error: null,
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSpotifyPlayerStore<T>(selector: (s: SpotifyPlayerState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state),
  );
}

useSpotifyPlayerStore.getState = () => state;
useSpotifyPlayerStore.setState = setState;
