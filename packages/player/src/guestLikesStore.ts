import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface GuestLikesState {
  likedTrackIds: string[];
  toggleLike: (trackId: string) => boolean;
  clearLikes: () => void;
}

export const useGuestLikesStore = create<GuestLikesState>()(
  persist(
    (set, get) => ({
      likedTrackIds: [],
      toggleLike: (trackId: string) => {
        const current = get().likedTrackIds;
        const exists = current.includes(trackId);
        const next = exists ? current.filter((id) => id !== trackId) : [...current, trackId];
        set({ likedTrackIds: next });
        return !exists;
      },
      clearLikes: () => set({ likedTrackIds: [] }),
    }),
    {
      name: 'adfree-music-guest-likes-v1',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined'
          ? window.localStorage
          : {
              getItem: () => null,
              setItem: () => undefined,
              removeItem: () => undefined,
            },
      ),
    },
  ),
);
