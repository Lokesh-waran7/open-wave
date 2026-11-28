import { MusicApiClient } from '@music/api-client';

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export const apiClient = new MusicApiClient({
  baseUrl,
  clientType: 'web',
});
