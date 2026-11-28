import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError, useAuthStore } from '@music/api-client';
import { useGuestLikesStore, usePlayerStore } from '@music/player';
import type { PlayerStateSyncDto } from '@music/utils';
import { apiClient } from '../api';

export interface PlaybackSyncControls {
  resumePrompt: PlayerStateSyncDto | null;
  acceptResumePrompt: () => void;
  dismissResumePrompt: () => void;
  syncNow: () => Promise<void>;
}

/**
 * Merges guest likes into the authenticated account, offers a non-disruptive
 * "Resume where you left off?" prompt if the server has a saved queue,
 * records play events after ~30 seconds, and syncs queue/position every 12s + on pause.
 */
export function usePlaybackSync(
  resumePrompt: PlayerStateSyncDto | null,
  setResumePrompt: (state: PlayerStateSyncDto | null) => void,
): PlaybackSyncControls {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const serverVersionRef = useRef<number>(0);
  const lastSyncAtRef = useRef<number>(0);
  const lastTrackIdRef = useRef<string | null>(null);
  const playedSecondsRef = useRef<number>(0);
  const playRecordedForTrackRef = useRef<string | null>(null);

  // Silent session restore on initial mount via HttpOnly refresh cookie
  useEffect(() => {
    if (initialized) return;
    void apiClient.refresh();
  }, [initialized]);

  // On login/session restore: union-merge guest likes and check server queue
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const onAuthenticated = async () => {
      const guestLikes = useGuestLikesStore.getState().likedTrackIds;
      if (guestLikes.length > 0) {
        await Promise.allSettled(guestLikes.map((trackId) => apiClient.likeTrack(trackId)));
        useGuestLikesStore.getState().clearLikes();
        void queryClient.invalidateQueries({ queryKey: ['library'] });
      }

      try {
        const serverState = await apiClient.getPlayerState();
        if (cancelled) return;
        serverVersionRef.current = serverState.version;
        if (serverState.queue.length > 0) {
          setResumePrompt(serverState);
        }
      } catch {
        // Ignore transient sync fetch errors
      }
    };

    void onAuthenticated();
    return () => {
      cancelled = true;
    };
  }, [user, queryClient, setResumePrompt]);

  const pushSync = async () => {
    if (!useAuthStore.getState().user) return;
    const { queue, currentIndex, positionSec } = usePlayerStore.getState();
    const queueTrackIds = queue.slice(0, 500).map((t) => t.id);

    try {
      const updated = await apiClient.updatePlayerState({
        queueTrackIds,
        currentIndex,
        positionSec,
        baseVersion: serverVersionRef.current,
      });
      serverVersionRef.current = updated.version;
      lastSyncAtRef.current = Date.now();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409 && err.body && typeof err.body === 'object') {
        const conflictState = err.body as PlayerStateSyncDto;
        if (typeof conflictState.version === 'number') {
          serverVersionRef.current = conflictState.version;
        }
      }
    }
  };

  // Subscribe to player store for 30s play reporting and 12s throttled + on-pause sync
  useEffect(() => {
    let lastTickMs = Date.now();
    const unsubscribe = usePlayerStore.subscribe((state, prevState) => {
      const now = Date.now();
      const trackId = state.currentTrack?.id ?? null;

      if (trackId !== lastTrackIdRef.current) {
        lastTrackIdRef.current = trackId;
        playedSecondsRef.current = 0;
        playRecordedForTrackRef.current = null;
        if (state.status === 'playing' || state.status === 'loading') {
          void pushSync();
        }
      }

      if (state.status === 'playing') {
        if (prevState.status === 'playing' && state.positionSec !== prevState.positionSec) {
          const delta = Math.min(2, Math.max(0, (now - lastTickMs) / 1000));
          playedSecondsRef.current += delta;
        }
        lastTickMs = now;

        if (trackId && playedSecondsRef.current >= 30 && playRecordedForTrackRef.current !== trackId) {
          playRecordedForTrackRef.current = trackId;
          void apiClient.recordPlay(trackId, 'web').catch(() => undefined);
        }

        if (now - lastSyncAtRef.current >= 12_000) {
          lastSyncAtRef.current = now;
          void pushSync();
        }
      } else if (state.status === 'paused' && prevState.status === 'playing') {
        void pushSync();
      }
    });

    return () => unsubscribe();
  }, []);

  return {
    resumePrompt,
    acceptResumePrompt: () => {
      if (!resumePrompt || resumePrompt.queue.length === 0) return;
      const idx = Math.max(0, Math.min(resumePrompt.currentIndex, resumePrompt.queue.length - 1));
      const track = resumePrompt.queue[idx] ?? null;
      usePlayerStore.getState().applyExternalState({
        queue: resumePrompt.queue,
        currentIndex: idx,
        track,
        status: 'paused',
        positionSec: resumePrompt.positionSec,
      });
      setResumePrompt(null);
    },
    dismissResumePrompt: () => setResumePrompt(null),
    syncNow: pushSync,
  };
}
