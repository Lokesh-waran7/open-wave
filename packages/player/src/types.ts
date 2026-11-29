import type { TrackSummary } from '@music/utils';

export type PlayerMode = 'solo' | 'jam';
export type RepeatMode = 'off' | 'all' | 'one';
export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

/**
 * Optional adapter implemented by Phase 4 Jam mode so the player store
 * can delegate playback commands to the Jam WebSocket session without
 * coupling packages/player to STOMP.
 */
export interface JamBridge {
  onPlay(): void;
  onPause(): void;
  onSeek(positionSec: number): void;
  onNext(): void;
  onPrevious(): void;
  onSetTrack?(track: TrackSummary, tracks: TrackSummary[], startIndex: number): void;
  onAddToQueue?(track: TrackSummary): void;
}

export interface PlayerState {
  mode: PlayerMode;
  jamBridge: JamBridge | null;
  queue: TrackSummary[];
  currentIndex: number;
  currentTrack: TrackSummary | null;
  status: PlayerStatus;
  positionSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  lastError: string | null;
  seekRequestSec: number | null;
  seekVersion: number;

  setMode: (mode: PlayerMode, bridge?: JamBridge | null) => void;
  setQueueAndPlay: (tracks: TrackSummary[], startIndex?: number) => void;
  addToQueue: (track: TrackSummary) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  next: (fromAutoAdvance?: boolean) => void;
  previous: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;

  // Internal/controller-driven updates
  setStatus: (status: PlayerStatus) => void;
  setPositionSec: (seconds: number) => void;
  setDurationSec: (seconds: number) => void;
  setLastError: (message: string | null) => void;
  applyExternalState: (patch: {
    track?: TrackSummary | null;
    queue?: TrackSummary[];
    currentIndex?: number;
    status?: PlayerStatus;
    positionSec?: number;
  }) => void;
}
