import type {
  AlbumDetail,
  ApiErrorPayload,
  ArtistDetail,
  AuthResponse,
  HomeResponse,
  JamPreviewResponse,
  JamSessionResponse,
  LibraryResponse,
  PagedResponse,
  PlayerStateSyncDto,
  PlayHistoryItem,
  PlaylistDetail,
  PlaylistSummary,
  SearchResponse,
  TrackSummary,
} from '@music/utils';
import { useAuthStore } from './authStore';
import { webCookieTokenStorage, type TokenStorage } from './tokenStorage';

export class ApiClientError extends Error {
  readonly status: number;
  readonly payload?: ApiErrorPayload;
  readonly body?: unknown;

  constructor(message: string, status: number, payload?: ApiErrorPayload, body?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.payload = payload;
    this.body = body;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  clientType?: 'web' | 'native';
  tokenStorage?: TokenStorage;
}

export class MusicApiClient {
  private readonly baseUrl: string;
  private readonly clientType: 'web' | 'native';
  private readonly tokenStorage: TokenStorage;
  private inflightRefresh: Promise<AuthResponse | null> | null = null;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.clientType = config.clientType ?? 'web';
    this.tokenStorage = config.tokenStorage ?? webCookieTokenStorage;
  }

  // ---- Catalog (public) ----

  async getHome(page = 0, size = 20): Promise<HomeResponse> {
    return this.request<HomeResponse>(`/home?page=${page}&size=${size}`);
  }

  async listTracks(params: { genre?: string; language?: string; page?: number; size?: number } = {}): Promise<PagedResponse<TrackSummary>> {
    const search = new URLSearchParams();
    if (params.genre) search.set('genre', params.genre);
    if (params.language) search.set('language', params.language);
    search.set('page', String(params.page ?? 0));
    search.set('size', String(params.size ?? 20));
    return this.request<PagedResponse<TrackSummary>>(`/tracks?${search.toString()}`);
  }

  async getTrack(id: string): Promise<TrackSummary> {
    return this.request<TrackSummary>(`/tracks/${encodeURIComponent(id)}`);
  }

  async search(query: string, page = 0, size = 20, language?: string, contentType?: string): Promise<SearchResponse> {
    const params = new URLSearchParams({
      q: query,
      page: String(page),
      size: String(size),
    });
    if (language) params.set('language', language);
    if (contentType) params.set('contentType', contentType);
    return this.request<SearchResponse>(`/search?${params.toString()}`);
  }

  async getArtist(id: string, page = 0, size = 20): Promise<ArtistDetail> {
    return this.request<ArtistDetail>(`/artists/${encodeURIComponent(id)}?page=${page}&size=${size}`);
  }

  async getAlbum(id: string, page = 0, size = 20): Promise<AlbumDetail> {
    return this.request<AlbumDetail>(`/albums/${encodeURIComponent(id)}?page=${page}&size=${size}`);
  }

  // ---- Auth ----

  async register(input: { email: string; password: string; displayName: string }): Promise<AuthResponse> {
    const res = await this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRetry: true,
    });
    await this.applyAuthResponse(res);
    return res;
  }

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const res = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRetry: true,
    });
    await this.applyAuthResponse(res);
    return res;
  }

  /**
   * Single-flight refresh: coalesces concurrent refresh calls in the current tab
   * and coordinates across tabs via Web Locks API when available.
   */
  async refresh(): Promise<AuthResponse | null> {
    if (this.inflightRefresh) {
      return this.inflightRefresh;
    }

    const executeRefresh = async (): Promise<AuthResponse | null> => {
      try {
        const storedNativeRefresh =
          this.clientType === 'native' ? await this.tokenStorage.getRefreshToken() : null;
        if (this.clientType === 'native' && !storedNativeRefresh) {
          useAuthStore.getState().clearSession();
          return null;
        }

        const res = await this.request<AuthResponse>('/auth/refresh', {
          method: 'POST',
          headers: {
            'X-Requested-With': 'OpenWave',
          },
          body: this.clientType === 'native' ? JSON.stringify({ refreshToken: storedNativeRefresh }) : undefined,
          skipAuthRetry: true,
        });
        await this.applyAuthResponse(res);
        return res;
      } catch {
        useAuthStore.getState().clearSession();
        if (this.clientType === 'native') {
          await this.tokenStorage.clearRefreshToken();
        }
        return null;
      }
    };

    const runWithLock = async (): Promise<AuthResponse | null> => {
      if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return navigator.locks.request('openwave-auth-refresh', executeRefresh);
      }
      return executeRefresh();
    };

    this.inflightRefresh = runWithLock().finally(() => {
      this.inflightRefresh = null;
    });

    return this.inflightRefresh;
  }

  async logout(): Promise<void> {
    try {
      const storedNativeRefresh =
        this.clientType === 'native' ? await this.tokenStorage.getRefreshToken() : null;
      await this.request<void>('/auth/logout', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'OpenWave',
        },
        body: this.clientType === 'native' && storedNativeRefresh
          ? JSON.stringify({ refreshToken: storedNativeRefresh })
          : undefined,
        skipAuthRetry: true,
      });
    } finally {
      useAuthStore.getState().clearSession();
      if (this.clientType === 'native') {
        await this.tokenStorage.clearRefreshToken();
      }
    }
  }

  // ---- Library, Playlists, Plays & Sync ----

  async getLibrary(page = 0, size = 20): Promise<LibraryResponse> {
    return this.request<LibraryResponse>(`/me/library?page=${page}&size=${size}`);
  }

  async getHistory(page = 0, size = 20): Promise<PagedResponse<PlayHistoryItem>> {
    return this.request<PagedResponse<PlayHistoryItem>>(`/me/history?page=${page}&size=${size}`);
  }

  async likeTrack(trackId: string): Promise<void> {
    return this.request<void>(`/likes/${encodeURIComponent(trackId)}`, { method: 'POST' });
  }

  async unlikeTrack(trackId: string): Promise<void> {
    return this.request<void>(`/likes/${encodeURIComponent(trackId)}`, { method: 'DELETE' });
  }

  async followArtist(artistId: string): Promise<void> {
    return this.request<void>(`/follows/${encodeURIComponent(artistId)}`, { method: 'POST' });
  }

  async unfollowArtist(artistId: string): Promise<void> {
    return this.request<void>(`/follows/${encodeURIComponent(artistId)}`, { method: 'DELETE' });
  }

  async recordPlay(trackId: string, device = 'web'): Promise<void> {
    return this.request<void>('/plays', {
      method: 'POST',
      body: JSON.stringify({ trackId, device }),
      skipAuthRetry: true,
    });
  }

  async getPlaylists(page = 0, size = 20): Promise<PagedResponse<PlaylistSummary>> {
    return this.request<PagedResponse<PlaylistSummary>>(`/playlists?page=${page}&size=${size}`);
  }

  async createPlaylist(input: { name: string; description?: string; isPublic?: boolean }): Promise<PlaylistSummary> {
    return this.request<PlaylistSummary>('/playlists', {
      method: 'POST',
      body: JSON.stringify({ ...input, isPublic: input.isPublic ?? false }),
    });
  }

  async getPlaylist(id: string): Promise<PlaylistDetail> {
    return this.request<PlaylistDetail>(`/playlists/${encodeURIComponent(id)}`);
  }

  async updatePlaylist(
    id: string,
    input: { name: string; description?: string; isPublic?: boolean },
  ): Promise<PlaylistSummary> {
    return this.request<PlaylistSummary>(`/playlists/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ ...input, isPublic: input.isPublic ?? false }),
    });
  }

  async deletePlaylist(id: string): Promise<void> {
    return this.request<void>(`/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<PlaylistDetail> {
    return this.request<PlaylistDetail>(`/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ trackId }),
    });
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<PlaylistDetail> {
    return this.request<PlaylistDetail>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
      { method: 'DELETE' },
    );
  }

  async reorderPlaylistTracks(playlistId: string, orderedTrackIds: string[]): Promise<PlaylistDetail> {
    return this.request<PlaylistDetail>(`/playlists/${encodeURIComponent(playlistId)}/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedTrackIds }),
    });
  }

  async getPlayerState(): Promise<PlayerStateSyncDto> {
    return this.request<PlayerStateSyncDto>('/me/player-state');
  }

  async updatePlayerState(input: {
    queueTrackIds: string[];
    currentIndex: number;
    positionSec: number;
    baseVersion: number;
  }): Promise<PlayerStateSyncDto> {
    return this.request<PlayerStateSyncDto>('/me/player-state', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async deleteAccount(password: string): Promise<void> {
    await this.request<void>('/me', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
    useAuthStore.getState().clearSession();
    if (this.clientType === 'native') {
      await this.tokenStorage.clearRefreshToken();
    }
  }

  // ---- Jam ----

  async createJam(input: {
    displayName?: string;
    initialTrackId?: string;
    queueTrackIds?: string[];
  } = {}): Promise<JamSessionResponse> {
    return this.request<JamSessionResponse>('/jams', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async getJamPreview(code: string): Promise<JamPreviewResponse> {
    return this.request<JamPreviewResponse>(`/jams/${encodeURIComponent(code)}`);
  }

  async joinJam(code: string, input: { displayName?: string } = {}): Promise<JamSessionResponse> {
    return this.request<JamSessionResponse>(`/jams/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async leaveJam(code: string, guestToken?: string): Promise<void> {
    return this.request<void>(`/jams/${encodeURIComponent(code)}/leave`, {
      method: 'POST',
      headers: guestToken ? { Authorization: `Bearer ${guestToken}` } : undefined,
    });
  }

  private async applyAuthResponse(res: AuthResponse): Promise<void> {
    useAuthStore.getState().setSession(res.accessToken, res.user);
    if (this.clientType === 'native' && res.refreshToken) {
      await this.tokenStorage.setRefreshToken(res.refreshToken);
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit & { skipAuthRetry?: boolean } = {},
  ): Promise<T> {
    const { skipAuthRetry, headers: customHeaders, ...rest } = init;
    const accessToken = useAuthStore.getState().accessToken;

    const headers = new Headers(customHeaders);
    headers.set('Accept', 'application/json');
    headers.set('X-Client-Type', this.clientType);
    if (rest.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...rest,
      headers,
      credentials: 'include',
    });

    if (response.status === 401 && !skipAuthRetry) {
      const refreshed = await this.refresh();
      if (refreshed) {
        return this.request<T>(path, { ...init, skipAuthRetry: true });
      }
    }

    if (!response.ok) {
      let rawBody: unknown;
      try {
        rawBody = await response.json();
      } catch {
        // Ignore JSON parse errors on non-JSON responses
      }
      const payload = (rawBody && typeof rawBody === 'object' && 'status' in rawBody)
        ? (rawBody as ApiErrorPayload)
        : undefined;
      throw new ApiClientError(
        payload?.message ?? `Request failed with status ${response.status}`,
        response.status,
        payload,
        rawBody,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }
}

export const defaultApiClient = new MusicApiClient({
  baseUrl: '/api/v1',
});
