import { describe, expect, it } from 'vitest';
import {
  computeClockOffsetFromSamples,
  computeReconnectDelayMs,
  evaluateDrift,
} from './jamSync';

describe('jamSync', () => {
  it('computes clock offset from lowest-RTT samples despite noisy outliers', () => {
    const result = computeClockOffsetFromSamples([
      { rttMs: 420, offsetMs: 900 }, // noisy high-RTT outlier
      { rttMs: 40, offsetMs: 120 },
      { rttMs: 50, offsetMs: 124 },
      { rttMs: 45, offsetMs: 122 },
      { rttMs: 380, offsetMs: -200 }, // noisy high-RTT outlier
    ]);

    expect(result.bestRttMs).toBe(40);
    expect(result.quality).toBe('good');
    expect(result.offsetMs).toBe(122);
  });

  it('evaluates drift thresholds, rate nudges, seek latency compensation, and cooldown', () => {
    // Within 50ms -> no adjustment
    expect(
      evaluateDrift({
        expectedPosMs: 10_000,
        actualPosMs: 9_970,
        nowMs: 50_000,
        lastSeekAtMs: 0,
      }),
    ).toEqual({ action: 'none', playbackRate: 1.0, driftMs: 30 });

    // 50-300ms behind -> speed up by 1.5%
    const nudgeAhead = evaluateDrift({
      expectedPosMs: 10_000,
      actualPosMs: 9_850,
      nowMs: 50_000,
      lastSeekAtMs: 0,
    });
    expect(nudgeAhead.action).toBe('nudge');
    expect(nudgeAhead.playbackRate).toBe(1.015);

    // >300ms drift outside cooldown -> seek with latency compensation
    const seekDecision = evaluateDrift({
      expectedPosMs: 10_000,
      actualPosMs: 9_400,
      nowMs: 50_000,
      lastSeekAtMs: 40_000,
      seekCooldownMs: 5000,
      avgSeekLatencyMs: 180,
    });
    expect(seekDecision.action).toBe('seek');
    expect(seekDecision.targetSeekSec).toBeCloseTo(10.18, 2);

    // >300ms drift inside cooldown -> falls back to 2% rate nudge instead of repeated seeking
    const cooldownDecision = evaluateDrift({
      expectedPosMs: 10_000,
      actualPosMs: 9_400,
      nowMs: 52_000,
      lastSeekAtMs: 50_000,
      seekCooldownMs: 5000,
    });
    expect(cooldownDecision.action).toBe('nudge');
    expect(cooldownDecision.playbackRate).toBe(1.02);
  });

  it('computes exponential backoff with jitter capped at 30s', () => {
    expect(computeReconnectDelayMs(0, 0)).toBe(1000);
    expect(computeReconnectDelayMs(1, 0.5)).toBe(2300);
    expect(computeReconnectDelayMs(10, 1)).toBe(30_000);
  });
});
