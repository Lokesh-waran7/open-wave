import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { workboxConfig } from './src/pwaConfig';

const rootEnvDir = path.resolve(__dirname, '../..');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootEnvDir, '');
  const spotifyBetaEnabled =
    (process.env.SPOTIFY_BETA_ENABLED ?? env.SPOTIFY_BETA_ENABLED) === 'true' ||
    (process.env.VITE_SPOTIFY_BETA_ENABLED ?? env.VITE_SPOTIFY_BETA_ENABLED) === 'true';
  const spotifyClientId =
    process.env.SPOTIFY_CLIENT_ID ||
    env.SPOTIFY_CLIENT_ID ||
    process.env.VITE_SPOTIFY_CLIENT_ID ||
    env.VITE_SPOTIFY_CLIENT_ID ||
    '';

  return {
    envDir: rootEnvDir,
    define: {
      global: 'globalThis',
      __SPOTIFY_BETA_ENABLED__: JSON.stringify(spotifyBetaEnabled),
      __SPOTIFY_CLIENT_ID__: JSON.stringify(spotifyClientId),
    },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'OpenWave — Ad-Free Music',
        short_name: 'OpenWave',
        description: 'Free, ad-free, open-licensed music streaming app',
        theme_color: '#10b981',
        background_color: '#020617',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: workboxConfig,
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ws': {
        target: 'http://localhost:8080',
        ws: true,
        changeOrigin: true,
      },
    },
  },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/testSetup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
