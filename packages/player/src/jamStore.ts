import { Client, type IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { create } from 'zustand';
import type { JamEventMessage, JamSessionResponse, JamState } from '@music/utils';
import { usePlayerStore } from './playerStore';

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
  disconnect: () => void;
  setLastNotice: (msg: string | null) => void;
}

export const useJamStore = create<JamStoreState>((set, get) => ({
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
}));
