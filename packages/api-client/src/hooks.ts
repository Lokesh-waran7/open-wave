import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  AlbumDetail,
  ArtistDetail,
  HomeResponse,
  PagedResponse,
  SearchResponse,
  TrackSummary,
} from '@music/utils';
import { defaultApiClient, type MusicApiClient } from './client';

export function useHomeQuery(
  page = 0,
  size = 20,
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<HomeResponse> {
  return useQuery({
    queryKey: ['home', page, size],
    queryFn: () => client.getHome(page, size),
    staleTime: 60_000,
  });
}

export function useTracksQuery(
  params: { genre?: string; page?: number; size?: number } = {},
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<PagedResponse<TrackSummary>> {
  return useQuery({
    queryKey: ['tracks', params.genre ?? 'all', params.page ?? 0, params.size ?? 20],
    queryFn: () => client.listTracks(params),
    staleTime: 60_000,
  });
}

export function useTrackQuery(
  id: string | undefined,
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<TrackSummary> {
  return useQuery({
    queryKey: ['track', id],
    queryFn: () => client.getTrack(id!),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useSearchQuery(
  query: string,
  page = 0,
  size = 20,
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<SearchResponse> {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ['search', trimmed, page, size],
    queryFn: () => client.search(trimmed, page, size),
    enabled: trimmed.length > 0,
    staleTime: 30_000,
  });
}

export function useArtistQuery(
  id: string | undefined,
  page = 0,
  size = 20,
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<ArtistDetail> {
  return useQuery({
    queryKey: ['artist', id, page, size],
    queryFn: () => client.getArtist(id!, page, size),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useAlbumQuery(
  id: string | undefined,
  page = 0,
  size = 20,
  client: MusicApiClient = defaultApiClient,
): UseQueryResult<AlbumDetail> {
  return useQuery({
    queryKey: ['album', id, page, size],
    queryFn: () => client.getAlbum(id!, page, size),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}
