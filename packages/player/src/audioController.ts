import { Howl, Howler } from 'howler';
import type { TrackSummary } from '@music/utils';
import { getNextTrackCandidate, usePlayerStore } from './playerStore';

export class AudioController {
  private activeHowl: Howl | null = null;
  private activeTrackId: string | null = null;
  private preloadHowl: Howl | null = null;
  private preloadTrackId: string | null = null;
  private retryCount = 0;
  private lastSeekVersion = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribe: (() => void) | null = null;
  private started = false;
  private avgSeekLatencyMs = 150;
  private pendingSeekStartedAt: number | null = null;

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    this.registerMediaSessionHandlers();
    const initial = usePlayerStore.getState();
    this.lastSeekVersion = initial.seekVersion;
    Howler.volume(initial.muted ? 0 : initial.volume);

    if (initial.currentTrack) {
      this.loadTrack(initial.currentTrack, false, initial.positionSec);
    }

    this.unsubscribe = usePlayerStore.subscribe((state, prevState) => {
      Howler.volume(state.muted ? 0 : state.volume);

      if (state.currentTrack?.id !== prevState.currentTrack?.id) {
        this.retryCount = 0;
        if (state.currentTrack) {
          const shouldPlay = state.status === 'playing' || state.status === 'loading';
          this.loadTrack(state.currentTrack, shouldPlay, 0);
        } else {
          this.unloadActive();
        }
        return;
      }

      if (state.status !== prevState.status && this.activeHowl) {
        if (state.status === 'playing' && !this.activeHowl.playing()) {
          this.activeHowl.play();
          this.startTicker();
        } else if (state.status === 'paused' && this.activeHowl.playing()) {
          this.activeHowl.pause();
          this.stopTicker();
        }
      }

      if (state.seekVersion !== this.lastSeekVersion && this.activeHowl) {
        this.lastSeekVersion = state.seekVersion;
        if (state.seekRequestSec !== null) {
          this.activeHowl.seek(state.seekRequestSec);
        }
      }
    });
  }

  stop(): void {
    this.stopTicker();
    this.unloadActive();
    this.unloadPreload();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.started = false;
  }

  setPlaybackRate(rate: number): void {
    if (!this.activeHowl) return;
    const clamped = Math.min(1.05, Math.max(0.95, rate));
    this.activeHowl.rate(clamped);
  }

  getAvgSeekLatencyMs(): number {
    return this.avgSeekLatencyMs;
  }

  seekAndMeasure(targetSec: number): void {
    if (!this.activeHowl) return;
    this.pendingSeekStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.activeHowl.seek(Math.max(0, targetSec));
  }

  private loadTrack(track: TrackSummary, autoPlay: boolean, initialSeekSec: number): void {
    this.unloadActive();
    this.activeTrackId = track.id;

    // Reuse preloaded Howl if it matches the requested track
    let howl: Howl;
    if (this.preloadHowl && this.preloadTrackId === track.id) {
      howl = this.preloadHowl;
      this.preloadHowl = null;
      this.preloadTrackId = null;
      this.attachHowlListeners(howl, track, autoPlay, initialSeekSec);
    } else {
      this.unloadPreload();
      howl = new Howl({
        src: [track.streamUrl],
        html5: true,
        preload: true,
        format: ['mp3', 'aac', 'm4a', 'ogg'],
      });
      this.attachHowlListeners(howl, track, autoPlay, initialSeekSec);
    }

    this.activeHowl = howl;
    this.updateMediaMetadata(track);

    if (autoPlay) {
      howl.play();
      this.startTicker();
    }
  }

  private attachHowlListeners(
    howl: Howl,
    track: TrackSummary,
    autoPlay: boolean,
    initialSeekSec: number,
  ): void {
    howl.off();

    howl.on('load', () => {
      if (this.activeTrackId !== track.id) return;
      const duration = howl.duration();
      if (duration > 0) {
        usePlayerStore.getState().setDurationSec(duration);
      }
      if (initialSeekSec > 0) {
        howl.seek(initialSeekSec);
      }
      if (!autoPlay && usePlayerStore.getState().status === 'loading') {
        usePlayerStore.getState().setStatus('paused');
      }
    });

    howl.on('play', () => {
      if (this.activeTrackId !== track.id) return;
      this.retryCount = 0;
      usePlayerStore.getState().setStatus('playing');
      usePlayerStore.getState().setLastError(null);
      this.updateMediaPlaybackState('playing');
      this.startTicker();
    });

    howl.on('pause', () => {
      if (this.activeTrackId !== track.id) return;
      this.updateMediaPlaybackState('paused');
      this.stopTicker();
    });

    howl.on('end', () => {
      if (this.activeTrackId !== track.id) return;
      this.stopTicker();
      usePlayerStore.getState().next(true);
    });

    howl.on('seek', () => {
      if (this.activeTrackId !== track.id || this.pendingSeekStartedAt === null) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const measured = Math.min(1500, Math.max(10, now - this.pendingSeekStartedAt));
      this.avgSeekLatencyMs = Math.round(this.avgSeekLatencyMs * 0.6 + measured * 0.4);
      this.pendingSeekStartedAt = null;
    });

    const handleFailure = () => {
      if (this.activeTrackId !== track.id) return;
      if (this.retryCount < 1) {
        this.retryCount += 1;
        usePlayerStore.getState().setLastError(`Retrying "${track.title}"...`);
        this.loadTrack(track, true, 0);
      } else {
        usePlayerStore.getState().setLastError(`Skipped "${track.title}" (stream unavailable)`);
        usePlayerStore.getState().next(true);
      }
    };

    howl.on('loaderror', handleFailure);
    howl.on('playerror', handleFailure);
  }

  private maybePreloadNext(): void {
    const state = usePlayerStore.getState();
    if (state.durationSec <= 0) return;
    const remaining = state.durationSec - state.positionSec;
    if (remaining > 15) return;

    const candidate = getNextTrackCandidate(state);
    if (!candidate || candidate.id === this.preloadTrackId || candidate.id === this.activeTrackId) {
      return;
    }

    this.unloadPreload();
    this.preloadTrackId = candidate.id;
    this.preloadHowl = new Howl({
      src: [candidate.streamUrl],
      html5: true,
      preload: true,
      format: ['mp3', 'aac', 'm4a', 'ogg'],
    });
  }

  private startTicker(): void {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      if (!this.activeHowl || !this.activeHowl.playing()) return;
      const pos = this.activeHowl.seek();
      if (typeof pos === 'number' && Number.isFinite(pos)) {
        usePlayerStore.getState().setPositionSec(pos);
        this.maybePreloadNext();
      }
    }, 500);
  }

  private stopTicker(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private unloadActive(): void {
    if (this.activeHowl) {
      this.activeHowl.off();
      this.activeHowl.unload();
      this.activeHowl = null;
    }
    this.activeTrackId = null;
  }

  private unloadPreload(): void {
    if (this.preloadHowl) {
      this.preloadHowl.off();
      this.preloadHowl.unload();
      this.preloadHowl = null;
    }
    this.preloadTrackId = null;
  }

  private registerMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => usePlayerStore.getState().play());
    ms.setActionHandler('pause', () => usePlayerStore.getState().pause());
    ms.setActionHandler('previoustrack', () => usePlayerStore.getState().previous());
    ms.setActionHandler('nexttrack', () => usePlayerStore.getState().next(false));
    ms.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        usePlayerStore.getState().seek(details.seekTime);
      }
    });
  }

  private updateMediaMetadata(track: TrackSummary): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle ?? undefined,
      artwork: track.coverUrl
        ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
  }

  private updateMediaPlaybackState(state: 'playing' | 'paused'): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = state;
  }
}

export const audioController = new AudioController();
