/**
 * Workbox configuration for the PWA service worker.
 * Only static app shell assets are precached.
 * Audio streams (external CDNs / range requests) and /api/ responses are NEVER cached:
 * runtimeCaching is intentionally empty and /api/, /ws, and Swagger routes are excluded from navigateFallback.
 */
export const workboxConfig = {
  globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
  runtimeCaching: [] as never[],
  navigateFallbackDenylist: [/^\/api\//, /^\/ws/, /^\/swagger-ui/, /^\/v3\/api-docs/] as RegExp[],
};
