import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore, useLibraryQuery } from '@music/api-client';
import { useGuestLikesStore } from '@music/player';
import type { TrackSummary } from '@music/utils';
import { apiClient } from '../api';

export function useLibraryActions() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const guestLikedIds = useGuestLikesStore((s) => s.likedTrackIds);
  const toggleGuestLike = useGuestLikesStore((s) => s.toggleLike);
  const libraryQuery = useLibraryQuery(0, 50, apiClient);

  const likedIdSet = useMemo(() => {
    if (!user) return new Set(guestLikedIds);
    const items = libraryQuery.data?.likedTracks.items ?? [];
    return new Set(items.map((t) => t.id));
  }, [user, guestLikedIds, libraryQuery.data]);

  const toggleLike = async (track: TrackSummary) => {
    if (!user) {
      toggleGuestLike(track.id);
      return;
    }
    if (likedIdSet.has(track.id)) {
      await apiClient.unlikeTrack(track.id);
    } else {
      await apiClient.likeTrack(track.id);
    }
    await queryClient.invalidateQueries({ queryKey: ['library'] });
  };

  return {
    isTrackLiked: (trackId: string) => likedIdSet.has(trackId),
    toggleLike,
  };
}
