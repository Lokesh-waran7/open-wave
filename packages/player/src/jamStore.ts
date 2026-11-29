import { Client, type IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { create } from 'zustand';
import type { JamControlMode, JamEventMessage, JamSessionResponse, JamState } from '@music/utils';
import { audioController } from './audioController';
import {
  computeClockOffsetFromSamples,
  computeReconnectDelayMs,
  evaluateDrift,
  type ClockSample,
  type SyncQuality,
} from './jamSync';
import { usePlayerStore } from './playerStore';
import type { JamBridge } from './types';

export type JamConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface JamFrameLogEntry {
  id: number;
  dir: 'OUT' | 'IN';
  destination: string;
  detail: string;
  at: number;
}

interface PongMessage {
  pingId: string;
  clientSendMs: number;
  serverTimeMs: number;
}

export interface JamStoreState {
  jamState: JamState | null;
  connectionStatus: JamConnectionStatus;
  participantId: string | null;
  displayName: string | null;
  guestToken: string | null;
  lastNotice: string | null;
  client: Client | null;

  clockOffsetMs: number;
  rttSamples: ClockSample[];
  syncQuality: SyncQuality;
  lastDriftMs: number;
  playbackRate: number;
  expectedPosMs: number;
  lastEventType: string | null;
  frameLog: JamFrameLogEntry[];

  connectSession: (session: JamSessionResponse, authToken: string, wsUrl?: string) => void;
  publish: (destination: string, body?: unknown) => void;
  setTrack: (trackId: string) => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (queueItemId: string) => void;
  reorderQueue: (orderedQueueItemIds: string[]) => void;
  clearQueue: () => void;
  setControlMode: (controlMode: JamControlMode) => void;
  suggestTrack: (trackId: string) => void;
  approveSuggestion: (suggestionId: string) => void;
  rejectSuggestion: (suggestionId: string) => void;
  removeParticipant: (participantId: string) => void;
  endJam: () => void;
  resyncFromSnapshot: () => void;
  disconnect: () => void;
  setLastNotice: (msg: string | null) => void;
}

export const useJamStore = create<JamStoreState>((set, get) => {
  let scheduledStartTimer: ReturnType<typeof setTimeout> | null = null;
  let driftTimer: ReturnType<typeof setInterval> | null = null;
  let pingRefreshTimer: ReturnType<typeof setInterval> | null = null;
  let frameSeq = 0;
  let pendingQueueIntent:
    | { kind: 'remove'; queueItemId: string }
    | { kind: 'reorder'; orderedQueueItemIds: string[] }
    | { kind: 'clear' }
    | null = null;

  const appendFrameLog = (dir: 'OUT' | 'IN', destination: string, detail: string) => {
    const entry: JamFrameLogEntry = {
      id: ++frameSeq,
      dir,
      destination,
      detail,
      at: Date.now(),
    };
    set((state) => ({
      frameLog: [...state.frameLog.slice(-29), entry],
    }));
  };
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let visibilityHandler: (() => void) | null = null;
  let lastSeekAtMs = 0;
  let reconnectAttempt = 0;

  const clearTimers = () => {
    if (scheduledStartTimer) {
      clearTimeout(scheduledStartTimer);
      scheduledStartTimer = null;
    }
    if (driftTimer) {
      clearInterval(driftTimer);
      driftTimer = null;
    }
    if (pingRefreshTimer) {
      clearInterval(pingRefreshTimer);
      pingRefreshTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
  };

  const computeExpectedPosMs = (state: JamState, clockOffsetMs: number): number => {
    if (state.status !== 'PLAYING') {
      return state.positionMs;
    }
    const serverNowMs = Date.now() + clockOffsetMs;
    return Math.max(0, state.positionMs + (serverNowMs - state.serverTimeMs));
  };

  const normalizeJamState = (state: JamState): JamState => ({
    ...state,
    queue: (state.queue ?? []).map((item) => {
      if (item && typeof item === 'object' && 'track' in item && item.track) {
        return item;
      }
      const rawTrack = item as unknown as JamState['currentTrack'];
      return {
        queueItemId: rawTrack?.id ?? '',
        track: rawTrack!,
        addedByParticipantId: '',
        addedByName: 'Listener',
        addedAt: '',
      };
    }),
  });

  const applyJamStateToPlayer = (rawState: JamState) => {
    const state = normalizeJamState(rawState);
    if (scheduledStartTimer) {
      clearTimeout(scheduledStartTimer);
      scheduledStartTimer = null;
    }

    const { clockOffsetMs } = get();
    const player = usePlayerStore.getState();
    const queueTracks = state.queue.map((item) => item.track);
    const trackIndex = state.currentTrack
      ? queueTracks.findIndex((t) => t.id === state.currentTrack?.id)
      : -1;
    const trackChanged = player.currentTrack?.id !== state.currentTrack?.id;
    const serverNowMs = Date.now() + clockOffsetMs;
    const delayUntilStartMs = state.status === 'PLAYING' ? state.serverTimeMs - serverNowMs : 0;

    if (state.status === 'PLAYING' && delayUntilStartMs > 25 && state.currentTrack) {
      // Scheduled start: preload/position track in paused state and start at exact scheduled moment
      const startSec = state.positionMs / 1000;
      player.applyExternalState({
        queue: queueTracks,
        currentIndex: trackIndex,
        track: state.currentTrack,
        status: 'paused',
        positionSec: startSec,
      });
      set({ expectedPosMs: state.positionMs });
      scheduledStartTimer = setTimeout(() => {
        scheduledStartTimer = null;
        if (get().jamState?.version === state.version && get().jamState?.status === 'PLAYING') {
          usePlayerStore.getState().applyExternalState({ status: 'playing', positionSec: startSec });
          audioController.setPlaybackRate(1.0);
        }
      }, delayUntilStartMs);
      return;
    }

    const expectedMs = computeExpectedPosMs(state, clockOffsetMs);
    const targetSec = expectedMs / 1000;
    const targetStatus = state.currentTrack
      ? state.status === 'PLAYING'
        ? 'playing'
        : 'paused'
      : 'idle';

    set({ expectedPosMs: expectedMs });
    player.applyExternalState({
      queue: queueTracks,
      currentIndex: trackIndex,
      track: state.currentTrack,
      status: targetStatus,
      positionSec: targetSec,
    });

    if (!trackChanged && state.currentTrack && Math.abs(player.positionSec - targetSec) > 0.3) {
      audioController.seekAndMeasure(targetSec);
      lastSeekAtMs = Date.now();
    }
    audioController.setPlaybackRate(1.0);
    set({ playbackRate: 1.0 });
  };

  const runClockSyncBurst = (code: string) => {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        const { client, connectionStatus } = get();
        if (!client || connectionStatus !== 'connected') return;
        client.publish({
          destination: `/app/jam.${code}.ping`,
          body: JSON.stringify({
            pingId: `${Date.now()}-${i}`,
            clientSendMs: Date.now(),
          }),
        });
      }, i * 150);
    }
  };

  const startDriftLoop = () => {
    if (driftTimer) clearInterval(driftTimer);
    driftTimer = setInterval(() => {
      const { jamState, clockOffsetMs } = get();
      if (!jamState || jamState.status !== 'PLAYING' || !jamState.currentTrack) {
        return;
      }
      const serverNowMs = Date.now() + clockOffsetMs;
      if (serverNowMs < jamState.serverTimeMs) {
        return; // Still waiting for scheduled start
      }

      const expectedMs = computeExpectedPosMs(jamState, clockOffsetMs);
      const actualMs = usePlayerStore.getState().positionSec * 1000;
      const decision = evaluateDrift({
        expectedPosMs: expectedMs,
        actualPosMs: actualMs,
        nowMs: Date.now(),
        lastSeekAtMs,
        seekCooldownMs: 5000,
        avgSeekLatencyMs: audioController.getAvgSeekLatencyMs(),
      });

      set({
        expectedPosMs: expectedMs,
        lastDriftMs: decision.driftMs,
        playbackRate: decision.playbackRate,
      });

      if (decision.action === 'seek' && decision.targetSeekSec !== undefined) {
        lastSeekAtMs = Date.now();
        audioController.setPlaybackRate(1.0);
        audioController.seekAndMeasure(decision.targetSeekSec);
      } else {
        audioController.setPlaybackRate(decision.playbackRate);
      }
    }, 2500);
  };

  const buildBridge = (): JamBridge => ({
    onPlay: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.play`, {
        baseVersion: jamState.version,
        positionMs: Math.round(usePlayerStore.getState().positionSec * 1000),
      });
    },
    onPause: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.pause`, {
        baseVersion: jamState.version,
        positionMs: Math.round(usePlayerStore.getState().positionSec * 1000),
      });
    },
    onSeek: (positionSec: number) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.seek`, {
        baseVersion: jamState.version,
        positionMs: Math.round(positionSec * 1000),
      });
    },
    onNext: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.next`, {
        baseVersion: jamState.version,
      });
    },
    onPrevious: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.previous`, {
        baseVersion: jamState.version,
      });
    },
    onSetTrack: (track) => {
      const { jamState, participantId, setTrack, suggestTrack } = get();
      if (!jamState) return;
      const isHost = participantId !== null && jamState.hostId === participantId;
      if (!isHost && jamState.controlMode === 'HOST_ONLY') {
        set({ lastNotice: 'Host Only mode: only the host can change tracks.' });
        return;
      }
      if (!isHost && jamState.controlMode === 'SUGGEST') {
        suggestTrack(track.id);
        set({ lastNotice: `Suggested "${track.title}" to the host.` });
        return;
      }
      setTrack(track.id);
    },
    onAddToQueue: (track) => {
      const { jamState, participantId, addToQueue, suggestTrack } = get();
      if (!jamState) return;
      const isHost = participantId !== null && jamState.hostId === participantId;
      if (!isHost && jamState.controlMode === 'HOST_ONLY') {
        set({ lastNotice: 'Host Only mode: only the host can edit the queue.' });
        return;
      }
      if (!isHost && jamState.controlMode === 'SUGGEST') {
        suggestTrack(track.id);
        set({ lastNotice: `Suggested "${track.title}" to the host.` });
        return;
      }
      addToQueue(track.id);
    },
  });

  return {
    jamState: null,
    connectionStatus: 'disconnected',
    participantId: null,
    displayName: null,
    guestToken: null,
    lastNotice: null,
    client: null,

    clockOffsetMs: 0,
    rttSamples: [],
    syncQuality: 'poor',
    lastDriftMs: 0,
    playbackRate: 1.0,
    expectedPosMs: 0,
    lastEventType: null,
    frameLog: [],

    connectSession: (session, authToken, wsUrl = '/ws') => {
      clearTimers();
      const existing = get().client;
      if (existing) {
        void existing.deactivate();
      }
      reconnectAttempt = 0;

      const normalizedState = normalizeJamState(session.state);
      set({
        jamState: normalizedState,
        connectionStatus: 'connecting',
        participantId: session.participantId,
        displayName: session.displayName,
        guestToken: session.guestToken,
        lastNotice: null,
        rttSamples: [],
        clockOffsetMs: 0,
        syncQuality: 'poor',
      });

      usePlayerStore.getState().setMode('jam', buildBridge());
      applyJamStateToPlayer(normalizedState);

      const stompClient = new Client({
        webSocketFactory: () => new SockJS(wsUrl),
        connectHeaders: {
          Authorization: `Bearer ${authToken}`,
        },
        reconnectDelay: 0, // Managed manually with exponential backoff + jitter
        onConnect: () => {
          reconnectAttempt = 0;
          set({ connectionStatus: 'connected' });

          stompClient.subscribe('/user/queue/pong', (frame: IMessage) => {
            try {
              const pong = JSON.parse(frame.body) as PongMessage;
              appendFrameLog('IN', '/user/queue/pong', `pong:${pong.pingId}`);
              const clientRecvMs = Date.now();
              const rttMs = Math.max(0, clientRecvMs - pong.clientSendMs);
              const offsetMs = pong.serverTimeMs - (pong.clientSendMs + rttMs / 2);

              const nextSamples = [...get().rttSamples.slice(-9), { rttMs, offsetMs }];
              const computed = computeClockOffsetFromSamples(nextSamples);
              set({
                rttSamples: nextSamples,
                clockOffsetMs: computed.offsetMs,
                syncQuality: computed.quality,
              });
            } catch {
              // Ignore malformed pong
            }
          });

          stompClient.subscribe(`/topic/jam/${session.code}`, (frame: IMessage) => {
            try {
              const event = JSON.parse(frame.body) as JamEventMessage;
              appendFrameLog(
                'IN',
                `/topic/jam/${session.code}`,
                `${event.type} v${event.state?.version ?? '?'}`,
              );
              if (event.state) {
                const myId = get().participantId;
                const stillPresent = !myId || event.state.participants.some((p) => p.participantId === myId);
                if (event.type === 'jam.ended' || event.type === 'jam.end' || !stillPresent) {
                  clearTimers();
                  usePlayerStore.getState().setMode('solo', null);
                  audioController.setPlaybackRate(1.0);
                  set({
                    jamState: null,
                    participantId: null,
                    displayName: null,
                    guestToken: null,
                    lastNotice: event.message ?? (!stillPresent ? 'You were removed from the Jam' : 'Jam ended'),
                    connectionStatus: 'disconnected',
                    client: null,
                  });
                  void stompClient.deactivate();
                } else {
                  const normalized = normalizeJamState(event.state);
                  const prevVersion = get().jamState?.version ?? null;
                  set({ jamState: normalized, lastEventType: event.type });
                  applyJamStateToPlayer(normalized);

                  if (prevVersion !== null && event.state.version > prevVersion + 1 && event.type !== 'jam.join') {
                    get().resyncFromSnapshot();
                  }

                  if (pendingQueueIntent) {
                    const intent = pendingQueueIntent;
                    pendingQueueIntent = null;
                    if (event.message === 'Queue changed') {
                      if (
                        intent.kind === 'remove' &&
                        event.state.queue.some((q) => q.queueItemId === intent.queueItemId)
                      ) {
                        get().publish(`/app/jam.${event.state.code}.queue.remove`, {
                          baseVersion: event.state.version,
                          queueItemId: intent.queueItemId,
                        });
                      } else if (
                        intent.kind === 'reorder' &&
                        intent.orderedQueueItemIds.length === event.state.queue.length &&
                        intent.orderedQueueItemIds.every((id) =>
                          event.state!.queue.some((q) => q.queueItemId === id),
                        )
                      ) {
                        get().publish(`/app/jam.${event.state.code}.queue.reorder`, {
                          baseVersion: event.state.version,
                          orderedQueueItemIds: intent.orderedQueueItemIds,
                        });
                      } else if (intent.kind === 'clear' && event.state.queue.length > 0) {
                        get().publish(`/app/jam.${event.state.code}.queue.clear`, {
                          baseVersion: event.state.version,
                        });
                      }
                    }
                  }
                }
              }
              if (event.message) {
                set({ lastNotice: event.message });
              }
            } catch {
              // Ignore malformed STOMP frames
            }
          });

          appendFrameLog('OUT', `/app/jam.${session.code}.join`, 'join');
          stompClient.publish({
            destination: `/app/jam.${session.code}.join`,
            body: '{}',
          });

          runClockSyncBurst(session.code);
          startDriftLoop();
          pingRefreshTimer = setInterval(() => runClockSyncBurst(session.code), 45_000);
        },
        onStompError: (frame) => {
          set({
            lastNotice: frame.headers['message'] ?? 'WebSocket connection error',
            connectionStatus: 'disconnected',
          });
        },
        onWebSocketClose: () => {
          if (get().client !== stompClient) return;
          set({ connectionStatus: 'disconnected' });
          const delay = computeReconnectDelayMs(reconnectAttempt++);
          reconnectTimer = setTimeout(() => {
            if (get().client === stompClient && !stompClient.active) {
              stompClient.activate();
            }
          }, delay);
        },
      });

      if (typeof document !== 'undefined') {
        visibilityHandler = () => {
          if (document.visibilityState === 'visible') {
            get().resyncFromSnapshot();
          }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
      }

      stompClient.activate();
      set({ client: stompClient });
    },

    resyncFromSnapshot: () => {
      const { jamState, client, connectionStatus } = get();
      if (!jamState) return;
      if (client && connectionStatus === 'connected') {
        client.publish({
          destination: `/app/jam.${jamState.code}.join`,
          body: '{}',
        });
        runClockSyncBurst(jamState.code);
      } else {
        applyJamStateToPlayer(jamState);
      }
    },

    publish: (destination, body = {}) => {
      const { client, connectionStatus } = get();
      if (!client || connectionStatus !== 'connected') return;
      const action = destination.split('.').pop() ?? destination;
      appendFrameLog('OUT', destination, action);
      client.publish({
        destination,
        body: JSON.stringify(body),
      });
    },

    setTrack: (trackId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.setTrack`, { baseVersion: jamState.version, trackId });
    },

    addToQueue: (trackId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.queue.add`, { baseVersion: jamState.version, trackId });
    },

    removeFromQueue: (queueItemId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      pendingQueueIntent = { kind: 'remove', queueItemId };
      publish(`/app/jam.${jamState.code}.queue.remove`, { baseVersion: jamState.version, queueItemId });
    },

    reorderQueue: (orderedQueueItemIds) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      pendingQueueIntent = { kind: 'reorder', orderedQueueItemIds };
      publish(`/app/jam.${jamState.code}.queue.reorder`, {
        baseVersion: jamState.version,
        orderedQueueItemIds,
      });
    },

    clearQueue: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      pendingQueueIntent = { kind: 'clear' };
      publish(`/app/jam.${jamState.code}.queue.clear`, {
        baseVersion: jamState.version,
      });
    },

    setControlMode: (controlMode) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.mode`, {
        baseVersion: jamState.version,
        controlMode,
      });
    },

    suggestTrack: (trackId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.suggest`, {
        baseVersion: jamState.version,
        trackId,
      });
    },

    approveSuggestion: (suggestionId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.suggest.approve`, {
        baseVersion: jamState.version,
        suggestionId,
      });
    },

    rejectSuggestion: (suggestionId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.suggest.reject`, {
        baseVersion: jamState.version,
        suggestionId,
      });
    },

    removeParticipant: (targetParticipantId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.kick`, {
        participantId: targetParticipantId,
      });
    },

    endJam: () => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.end`, {});
    },

    disconnect: () => {
      clearTimers();
      const { client, jamState } = get();
      if (client && jamState) {
        try {
          if (client.connected) {
            client.publish({
              destination: `/app/jam.${jamState.code}.leave`,
              body: '{}',
            });
          }
        } catch {
          // Ignore publish error on disconnect
        }
        void client.deactivate();
      }
      audioController.setPlaybackRate(1.0);
      usePlayerStore.getState().setMode('solo', null);
      set({
        jamState: null,
        connectionStatus: 'disconnected',
        participantId: null,
        displayName: null,
        guestToken: null,
        client: null,
        clockOffsetMs: 0,
        rttSamples: [],
        syncQuality: 'poor',
        lastDriftMs: 0,
        playbackRate: 1.0,
        expectedPosMs: 0,
        lastEventType: null,
        frameLog: [],
      });
    },

    setLastNotice: (lastNotice) => set({ lastNotice }),
  };
});
