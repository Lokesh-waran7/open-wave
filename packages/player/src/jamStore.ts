import { Client, type IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { create } from 'zustand';
import type { JamEventMessage, JamSessionResponse, JamState } from '@music/utils';
import { usePlayerStore } from './playerStore';
import type { JamBridge } from './types';

export type JamConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface JamStoreState {
  jamState: JamState | null;
  connectionStatus: JamConnectionStatus;
  participantId: string | null;
  displayName: string | null;
  guestToken: string | null;
  lastNotice: string | null;
  client: Client | null;

  connectSession: (session: JamSessionResponse, authToken: string, wsUrl?: string) => void;
  publish: (destination: string, body?: unknown) => void;
  setTrack: (trackId: string) => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (trackId: string) => void;
  reorderQueue: (orderedTrackIds: string[]) => void;
  disconnect: () => void;
  setLastNotice: (msg: string | null) => void;
}

function applyJamStateToPlayer(state: JamState): void {
  const player = usePlayerStore.getState();
  const trackIndex = state.currentTrack
    ? state.queue.findIndex((t) => t.id === state.currentTrack?.id)
    : -1;
  const elapsedMs = state.status === 'PLAYING' ? Math.max(0, Date.now() - state.serverTimeMs) : 0;
  const targetSec = (state.positionMs + elapsedMs) / 1000;
  const trackChanged = player.currentTrack?.id !== state.currentTrack?.id;
  const targetStatus = state.currentTrack
    ? state.status === 'PLAYING'
      ? 'playing'
      : 'paused'
    : 'idle';

  player.applyExternalState({
    queue: state.queue,
    currentIndex: trackIndex,
    track: state.currentTrack,
    status: targetStatus,
    positionSec: targetSec,
  });

  if (!trackChanged && state.currentTrack && Math.abs(player.positionSec - targetSec) > 0.5) {
    usePlayerStore.setState((s) => ({
      seekRequestSec: targetSec,
      seekVersion: s.seekVersion + 1,
    }));
  }
}

export const useJamStore = create<JamStoreState>((set, get) => {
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
  });

  return {
    jamState: null,
    connectionStatus: 'disconnected',
    participantId: null,
    displayName: null,
    guestToken: null,
    lastNotice: null,
    client: null,

    connectSession: (session, authToken, wsUrl = '/ws') => {
      const existing = get().client;
      if (existing) {
        void existing.deactivate();
      }

      set({
        jamState: session.state,
        connectionStatus: 'connecting',
        participantId: session.participantId,
        displayName: session.displayName,
        guestToken: session.guestToken,
        lastNotice: null,
      });

      usePlayerStore.getState().setMode('jam', buildBridge());
      applyJamStateToPlayer(session.state);

      const stompClient = new Client({
        webSocketFactory: () => new SockJS(wsUrl),
        connectHeaders: {
          Authorization: `Bearer ${authToken}`,
        },
        reconnectDelay: 3000,
        onConnect: () => {
          set({ connectionStatus: 'connected' });
          stompClient.subscribe(`/topic/jam/${session.code}`, (frame: IMessage) => {
            try {
              const event = JSON.parse(frame.body) as JamEventMessage;
              if (event.state) {
                set({ jamState: event.state });
                if (event.type === 'jam.end') {
                  usePlayerStore.getState().setMode('solo', null);
                  set({ lastNotice: event.message ?? 'Jam ended' });
                  void stompClient.deactivate();
                  set({ connectionStatus: 'disconnected', client: null });
                } else {
                  applyJamStateToPlayer(event.state);
                }
              }
              if (event.message) {
                set({ lastNotice: event.message });
              }
            } catch {
              // Ignore malformed STOMP frames
            }
          });
          stompClient.publish({
            destination: `/app/jam.${session.code}.join`,
            body: '{}',
          });
        },
        onStompError: (frame) => {
          set({
            lastNotice: frame.headers['message'] ?? 'WebSocket connection error',
            connectionStatus: 'disconnected',
          });
        },
        onWebSocketClose: () => {
          if (get().client === stompClient) {
            set({ connectionStatus: 'disconnected' });
          }
        },
      });

      stompClient.activate();
      set({ client: stompClient });
    },

    publish: (destination, body = {}) => {
      const { client, connectionStatus } = get();
      if (!client || connectionStatus !== 'connected') return;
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

    removeFromQueue: (trackId) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.queue.remove`, { baseVersion: jamState.version, trackId });
    },

    reorderQueue: (orderedTrackIds) => {
      const { jamState, publish } = get();
      if (!jamState) return;
      publish(`/app/jam.${jamState.code}.queue.reorder`, {
        baseVersion: jamState.version,
        orderedTrackIds,
      });
    },

    disconnect: () => {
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
      usePlayerStore.getState().setMode('solo', null);
      set({
        jamState: null,
        connectionStatus: 'disconnected',
        participantId: null,
        displayName: null,
        guestToken: null,
        client: null,
      });
    },

    setLastNotice: (lastNotice) => set({ lastNotice }),
  };
});
