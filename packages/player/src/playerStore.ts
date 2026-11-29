import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { TrackSummary } from '@music/utils';
import type { JamBridge, PlayerMode, PlayerState, PlayerStatus, RepeatMode } from './types';

const REPEAT_ORDER: RepeatMode[] = ['off', 'all', 'one'];

function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0.8));
}

function computeNextIndex(
  queue: TrackSummary[],
  currentIndex: number,
  shuffle: boolean,
  repeat: RepeatMode,
  fromAutoAdvance: boolean,
): number {
  if (queue.length === 0) return -1;
  if (fromAutoAdvance && repeat === 'one' && currentIndex >= 0) {
    return currentIndex;
  }
  if (shuffle && queue.length > 1) {
    let candidate = currentIndex;
    while (candidate === currentIndex) {
      candidate = Math.floor(Math.random() * queue.length);
    }
    return candidate;
  }
  const next = currentIndex + 1;
  if (next < queue.length) return next;
  return repeat === 'all' ? 0 : -1;
}

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      mode: 'solo',
      jamBridge: null,
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      status: 'idle',
      positionSec: 0,
      durationSec: 0,
      volume: 0.85,
      muted: false,
      shuffle: false,
      repeat: 'off',
      lastError: null,
      seekRequestSec: null,
      seekVersion: 0,

      setMode: (mode: PlayerMode, bridge: JamBridge | null = null) => {
        set({ mode, jamBridge: bridge });
      },

      setQueueAndPlay: (tracks: TrackSummary[], startIndex = 0) => {
        if (tracks.length === 0) return;
        const safeIndex = Math.min(Math.max(0, startIndex), tracks.length - 1);
        const selected = tracks[safeIndex] ?? null;
        const { mode, jamBridge } = get();
        if (mode === 'jam' && jamBridge?.onSetTrack && selected) {
          jamBridge.onSetTrack(selected, tracks, safeIndex);
          return;
        }
        set({
          queue: tracks,
          currentIndex: safeIndex,
          currentTrack: selected,
          positionSec: 0,
          durationSec: selected?.durationSec ?? 0,
          status: selected ? 'loading' : 'idle',
          lastError: null,
        });
      },

      addToQueue: (track: TrackSummary) => {
        const { mode, jamBridge, queue, currentTrack } = get();
        if (mode === 'jam' && jamBridge?.onAddToQueue) {
          jamBridge.onAddToQueue(track);
          return;
        }
        const nextQueue = [...queue, track];
        if (!currentTrack) {
          set({
            queue: nextQueue,
            currentIndex: 0,
            currentTrack: track,
            positionSec: 0,
            durationSec: track.durationSec,
            status: 'paused',
          });
        } else {
          set({ queue: nextQueue });
        }
      },

      removeFromQueue: (index: number) => {
        const { queue, currentIndex } = get();
        if (index < 0 || index >= queue.length) return;
        const nextQueue = queue.filter((_, i) => i !== index);
        if (nextQueue.length === 0) {
          set({
            queue: [],
            currentIndex: -1,
            currentTrack: null,
            status: 'idle',
            positionSec: 0,
            durationSec: 0,
          });
          return;
        }
        let nextIndex = currentIndex;
        if (index < currentIndex) {
          nextIndex = currentIndex - 1;
        } else if (index === currentIndex) {
          nextIndex = Math.min(index, nextQueue.length - 1);
        }
        const nextTrack = nextQueue[nextIndex] ?? null;
        set({
          queue: nextQueue,
          currentIndex: nextIndex,
          currentTrack: nextTrack,
        });
      },

      clearQueue: () => {
        set({
          queue: [],
          currentIndex: -1,
          currentTrack: null,
          status: 'idle',
          positionSec: 0,
          durationSec: 0,
          lastError: null,
        });
      },

      play: () => {
        const { mode, jamBridge, currentTrack } = get();
        if (mode === 'jam' && jamBridge) {
          jamBridge.onPlay();
          return;
        }
        if (currentTrack) {
          set({ status: 'playing', lastError: null });
        }
      },

      pause: () => {
        const { mode, jamBridge } = get();
        if (mode === 'jam' && jamBridge) {
          jamBridge.onPause();
          return;
        }
        set({ status: 'paused' });
      },

      togglePlay: () => {
        const { status, play, pause } = get();
        if (status === 'playing' || status === 'loading') {
          pause();
        } else {
          play();
        }
      },

      seek: (seconds: number) => {
        const { mode, jamBridge, durationSec, seekVersion } = get();
        const clamped = Math.max(0, Math.min(seconds, durationSec || seconds));
        if (mode === 'jam' && jamBridge) {
          jamBridge.onSeek(clamped);
          return;
        }
        set({
          positionSec: clamped,
          seekRequestSec: clamped,
          seekVersion: seekVersion + 1,
        });
      },

      next: (fromAutoAdvance = false) => {
        const { mode, jamBridge, queue, currentIndex, shuffle, repeat } = get();
        if (mode === 'jam' && jamBridge) {
          jamBridge.onNext();
          return;
        }
        const nextIdx = computeNextIndex(queue, currentIndex, shuffle, repeat, fromAutoAdvance);
        if (nextIdx === -1) {
          set({ status: 'paused', positionSec: 0 });
          return;
        }
        const nextTrack = queue[nextIdx] ?? null;
        set({
          currentIndex: nextIdx,
          currentTrack: nextTrack,
          positionSec: 0,
          durationSec: nextTrack?.durationSec ?? 0,
          status: nextTrack ? 'loading' : 'idle',
          lastError: null,
        });
      },

      previous: () => {
        const { mode, jamBridge, queue, currentIndex, positionSec, seek } = get();
        if (mode === 'jam' && jamBridge) {
          jamBridge.onPrevious();
          return;
        }
        if (positionSec > 3) {
          seek(0);
          return;
        }
        if (queue.length === 0) return;
        const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
        const prevTrack = queue[prevIdx] ?? null;
        set({
          currentIndex: prevIdx,
          currentTrack: prevTrack,
          positionSec: 0,
          durationSec: prevTrack?.durationSec ?? 0,
          status: prevTrack ? 'loading' : 'idle',
          lastError: null,
        });
      },

      setVolume: (volume: number) => set({ volume: clampVolume(volume), muted: false }),
      toggleMute: () => set((state) => ({ muted: !state.muted })),
      toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
      cycleRepeat: () =>
        set((state) => {
          const idx = REPEAT_ORDER.indexOf(state.repeat);
          return { repeat: REPEAT_ORDER[(idx + 1) % REPEAT_ORDER.length] ?? 'off' };
        }),

      setStatus: (status: PlayerStatus) => set({ status }),
      setPositionSec: (positionSec: number) => set({ positionSec }),
      setDurationSec: (durationSec: number) => set({ durationSec }),
      setLastError: (lastError: string | null) => set({ lastError }),

      applyExternalState: (patch) => {
        set((state) => ({
          ...state,
          ...(patch.queue !== undefined ? { queue: patch.queue } : {}),
          ...(patch.currentIndex !== undefined ? { currentIndex: patch.currentIndex } : {}),
          ...(patch.track !== undefined ? { currentTrack: patch.track } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.positionSec !== undefined ? { positionSec: patch.positionSec } : {}),
        }));
      },
    }),
    {
      name: 'adfree-music-player-v1',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined'
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => undefined,
              removeItem: () => undefined,
            },
      ),
      partialize: (state) => ({
        queue: state.queue,
        currentIndex: state.currentIndex,
        currentTrack: state.currentTrack,
        positionSec: state.positionSec,
        volume: state.volume,
        muted: state.muted,
        shuffle: state.shuffle,
        repeat: state.repeat,
      }),
      onRehydrateStorage: () => (state) => {
        // Never auto-play on page reload (browser autoplay rules); resume paused.
        if (state && state.currentTrack) {
          state.status = 'paused';
        }
      },
    },
  ),
);

export function getNextTrackCandidate(state: Pick<PlayerState, 'queue' | 'currentIndex' | 'shuffle' | 'repeat'>): TrackSummary | null {
  if (state.queue.length === 0 || state.shuffle) return null;
  const idx = computeNextIndex(state.queue, state.currentIndex, false, state.repeat, true);
  return idx >= 0 ? (state.queue[idx] ?? null) : null;
}
