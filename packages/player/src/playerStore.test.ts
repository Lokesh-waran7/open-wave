import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackSummary } from '@music/utils';
import { usePlayerStore } from './playerStore';

const trackA: TrackSummary = {
  id: 't1',
  title: 'Morning Mist',
  artistId: 'a1',
  artistName: 'Open Artist',
  albumId: null,
  albumTitle: null,
  coverUrl: null,
  durationSec: 180,
  genre: 'ambient',
  streamUrl: 'https://example.com/a.mp3',
  bitrate: 192,
  licenseType: 'CC BY',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  source: 'JAMENDO',
  externalId: 'j1',
  downloadAllowed: true,
};

const trackB: TrackSummary = {
  ...trackA,
  id: 't2',
  title: 'Evening Glow',
  externalId: 'j2',
  streamUrl: 'https://example.com/b.mp3',
};

describe('usePlayerStore', () => {
  beforeEach(() => {
    usePlayerStore.setState({
      mode: 'solo',
      jamBridge: null,
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      status: 'idle',
      positionSec: 0,
      durationSec: 0,
      volume: 0.85,
      muted: false,
      shuffle: false,
      repeat: 'off',
      lastError: null,
      seekRequestSec: null,
      seekVersion: 0,
    });
  });

  it('sets queue and advances through tracks with repeat modes', () => {
    const store = usePlayerStore.getState();
    store.setQueueAndPlay([trackA, trackB], 0);

    expect(usePlayerStore.getState().currentTrack?.id).toBe('t1');
    expect(usePlayerStore.getState().status).toBe('loading');

    usePlayerStore.getState().next(false);
    expect(usePlayerStore.getState().currentTrack?.id).toBe('t2');

    // End of queue with repeat 'off' pauses
    usePlayerStore.getState().next(true);
    expect(usePlayerStore.getState().status).toBe('paused');

    // Repeat 'all' wraps around
    usePlayerStore.getState().cycleRepeat(); // 'all'
    usePlayerStore.getState().next(false);
    expect(usePlayerStore.getState().currentTrack?.id).toBe('t1');
  });

  it('clamps volume and delegates to jamBridge when in jam mode', () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    const onSeek = vi.fn();
    const onNext = vi.fn();
    const onPrevious = vi.fn();
    const onSetTrack = vi.fn();
    const onAddToQueue = vi.fn();

    usePlayerStore.getState().setVolume(2.5);
    expect(usePlayerStore.getState().volume).toBe(1);

    usePlayerStore.getState().setMode('jam', {
      onPlay,
      onPause,
      onSeek,
      onNext,
      onPrevious,
      onSetTrack,
      onAddToQueue,
    });
    usePlayerStore.getState().play();
    usePlayerStore.getState().seek(42);
    usePlayerStore.getState().next();
    usePlayerStore.getState().setQueueAndPlay([trackA, trackB], 1);
    usePlayerStore.getState().addToQueue(trackA);

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(42);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onSetTrack).toHaveBeenCalledWith(trackB, [trackA, trackB], 1);
    expect(onAddToQueue).toHaveBeenCalledWith(trackA);
    // Should not overwrite local solo queue directly while in jam mode
    expect(usePlayerStore.getState().currentTrack).toBeNull();
  });
});
