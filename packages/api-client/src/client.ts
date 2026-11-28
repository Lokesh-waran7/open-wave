import type {
  AlbumDetail,
  ApiErrorPayload,
  ArtistDetail,
  HomeResponse,
  PagedResponse,
  SearchResponse,
  TrackSummary,
} from '@music/utils';

export class ApiClientError extends Error {
  readonly status: number;
  readonly payload?: ApiErrorPayload;

  constructor(message: string, status: number, payload?: ApiErrorPayload) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.payload = payload;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
}

export class MusicApiClient {
  private readonly baseUrl: string;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
  }

  async getHome(page = 0, size = 20): Promise<HomeResponse> {
    return this.request<HomeResponse>(`/home?page=${page}&size=${size}`);
  }

  async listTracks(params: { genre?: string; page?: number; size?: number } = {}): Promise<PagedResponse<TrackSummary>> {
    const search = new URLSearchParams();
    if (params.genre) search.set('genre', params.genre);
    search.set('page', String(params.page ?? 0));
    search.set('size', String(params.size ?? 20));
    return this.request<PagedResponse<TrackSummary>>(`/tracks?${search.toString()}`);
  }

  async getTrack(id: string): Promise<TrackSummary> {
    return this.request<TrackSummary>(`/tracks/${encodeURIComponent(id)}`);
  }

  async search(query: string, page = 0, size = 20): Promise<SearchResponse> {
    const params = new URLSearchParams({
      q: query,
      page: String(page),
      size: String(size),
    });
    return this.request<SearchResponse>(`/search?${params.toString()}`);
  }

  async getArtist(id: string, page = 0, size = 20): Promise<ArtistDetail> {
    return this.request<ArtistDetail>(`/artists/${encodeURIComponent(id)}?page=${page}&size=${size}`);
  }

  async getAlbum(id: string, page = 0, size = 20): Promise<AlbumDetail> {
    return this.request<AlbumDetail>(`/albums/${encodeURIComponent(id)}?page=${page}&size=${size}`);
  }

  private async request<T>(path: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      let payload: ApiErrorPayload | undefined;
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        // Ignore JSON parse errors on non-JSON error responses
      }
      throw new ApiClientError(
        payload?.message ?? `Request failed with status ${response.status}`,
        response.status,
        payload,
      );
    }

    return (await response.json()) as T;
  }
}

export const defaultApiClient = new MusicApiClient({
  baseUrl: 'http://localhost:8080/api/v1',
});
