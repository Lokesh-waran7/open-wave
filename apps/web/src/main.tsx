import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { audioController } from '@music/player';
import { App } from './App';
import './index.css';

// Start the global audio controller outside React so playback survives navigation.
audioController.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
