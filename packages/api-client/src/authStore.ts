import { create } from 'zustand';
import type { AuthUser } from '@music/utils';

export interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  initialized: boolean;
  setSession: (accessToken: string, user: AuthUser) => void;
  clearSession: () => void;
  setInitialized: (initialized: boolean) => void;
}

/**
 * Access token is kept strictly in memory (never in localStorage).
 * Web relies on HttpOnly refresh cookies; native wrappers use TokenStorage.
 */
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  initialized: false,
  setSession: (accessToken, user) => set({ accessToken, user, initialized: true }),
  clearSession: () => set({ accessToken: null, user: null, initialized: true }),
  setInitialized: (initialized) => set({ initialized }),
}));
