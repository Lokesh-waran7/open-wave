import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { audioController } from '@music/player';
import { App } from './App';
import { SPOTIFY_BETA_ENABLED, SPOTIFY_CLIENT_ID } from './config/spotify';
import './index.css';

if (import.meta.env.DEV) {
  console.info('[OpenWave] Spotify beta:', {
    enabled: SPOTIFY_BETA_ENABLED,
    clientIdConfigured: Boolean(SPOTIFY_CLIENT_ID),
  });
}

// Start the global audio controller outside React so playback survives navigation.
audioController.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
