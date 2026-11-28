export interface ClockSample {
  rttMs: number;
  offsetMs: number;
}

export type SyncQuality = 'good' | 'fair' | 'poor';

/**
 * Computes NTP-style clock offset (serverTimeMs - clientTimeMs) using the
 * lowest-RTT samples to minimize asymmetric network jitter.
 */
export function computeClockOffsetFromSamples(samples: ClockSample[]): {
  offsetMs: number;
  bestRttMs: number;
  quality: SyncQuality;
} {
  if (samples.length === 0) {
    return { offsetMs: 0, bestRttMs: 0, quality: 'poor' };
  }

  const sorted = [...samples].sort((a, b) => a.rttMs - b.rttMs);
  const topCount = Math.max(1, Math.min(3, Math.ceil(sorted.length / 2)));
  const best = sorted.slice(0, topCount);

  const avgOffset = best.reduce((sum, s) => sum + s.offsetMs, 0) / best.length;
  const bestRttMs = sorted[0]?.rttMs ?? 0;

  let quality: SyncQuality = 'poor';
  if (bestRttMs <= 120) {
    quality = 'good';
  } else if (bestRttMs <= 300) {
    quality = 'fair';
  }

  return {
    offsetMs: Math.round(avgOffset),
    bestRttMs: Math.round(bestRttMs),
    quality,
  };
}

export interface DriftDecision {
  action: 'none' | 'nudge' | 'seek';
  playbackRate: number;
  targetSeekSec?: number;
  driftMs: number;
}

export interface DriftEvalInput {
  expectedPosMs: number;
  actualPosMs: number;
  nowMs: number;
  lastSeekAtMs: number;
  seekCooldownMs?: number;
  avgSeekLatencyMs?: number;
}

/**
 * Evaluates playback drift and decides whether to stay at 1.0x, nudge playbackRate
 * by ±1.5% (50-300 ms drift), or seek (>300 ms drift, respecting seek cooldown and
 * compensating for measured seek latency).
 */
export function evaluateDrift(input: DriftEvalInput): DriftDecision {
  const seekCooldownMs = input.seekCooldownMs ?? 5000;
  const avgSeekLatencyMs = input.avgSeekLatencyMs ?? 150;
  const driftMs = input.expectedPosMs - input.actualPosMs;
  const absDrift = Math.abs(driftMs);

  if (absDrift > 300) {
    if (input.nowMs - input.lastSeekAtMs >= seekCooldownMs) {
      const compensatedMs = Math.max(0, input.expectedPosMs + avgSeekLatencyMs);
      return {
        action: 'seek',
        playbackRate: 1.0,
        targetSeekSec: compensatedMs / 1000,
        driftMs,
      };
    }
    return {
      action: 'nudge',
      playbackRate: driftMs > 0 ? 1.02 : 0.98,
      driftMs,
    };
  }

  if (absDrift >= 50) {
    return {
      action: 'nudge',
      playbackRate: driftMs > 0 ? 1.015 : 0.985,
      driftMs,
    };
  }

  return {
    action: 'none',
    playbackRate: 1.0,
    driftMs,
  };
}

/**
 * Computes exponential backoff with full jitter for WebSocket reconnects.
 */
export function computeReconnectDelayMs(attempt: number, randomFactor = Math.random()): number {
  const baseMs = 1000;
  const maxMs = 30_000;
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.round(exp * 0.3 * Math.min(1, Math.max(0, randomFactor)));
  return Math.min(maxMs, exp + jitter);
}
