import { MusicApiClient } from '@music/api-client';

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;
const isLocalhostUrl =
  typeof configuredBaseUrl === 'string' &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configuredBaseUrl);
const isBrowserOnLan =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1';

const baseUrl =
  import.meta.env.DEV && isLocalhostUrl && isBrowserOnLan
    ? '/api/v1'
    : (configuredBaseUrl ?? '/api/v1');

export const apiClient = new MusicApiClient({
  baseUrl,
  clientType: 'web',
});

const configuredWsUrl = import.meta.env.VITE_WS_URL;
const isLocalhostWs =
  typeof configuredWsUrl === 'string' &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configuredWsUrl);

export const wsUrl =
  import.meta.env.DEV && isLocalhostWs && isBrowserOnLan
    ? '/ws'
    : (configuredWsUrl ?? '/ws');
