import { describe, expect, it } from 'vitest';
import { contactTime, loudness, renderHit, renderRoom, TOP, type Hit } from '../../src/scene/synth';

const RATE = 48000;
const KINDS = Object.keys(TOP) as Hit[];

/** Share of the energy between two frequencies, and the middle of the spectrum. */
function spectrum(d: Float32Array): { centre: number; share: (lo: number, hi: number) => number } {
  const step = 40;
  const bins: number[] = [];
  for (let f = step; f < 12000; f += step) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < d.length; i++) {
      const a = (2 * Math.PI * f * i) / RATE;
      re += d[i]! * Math.cos(a);
      im += d[i]! * Math.sin(a);
    }
    bins.push(re * re + im * im);
  }
  const total = bins.reduce((a, b) => a + b, 0);
  return {
    centre: bins.reduce((a, b, i) => a + b * (i + 1) * step, 0) / total,
    share: (lo, hi) =>
      bins.reduce((a, b, i) => a + ((i + 1) * step >= lo && (i + 1) * step < hi ? b : 0), 0) / total,
  };
}
/** Milliseconds until the sound stays 30 dB below its peak. */
function length(d: Float32Array): number {
  const m = Math.max(...d.map(Math.abs));
  let i = d.length - 1;
  while (i > 0 && Math.abs(d[i]!) < m * 0.0316) i--;
  return (1000 * i) / RATE;
}

describe('impact sounds', () => {
  it('are finite, never clip and end in silence, at every speed', () => {
    for (const k of KINDS)
      for (const v of [0.02, 0.3, 1, TOP[k], TOP[k] * 3]) {
        const d = renderHit(k, v, RATE);
        const m = Math.max(...d.map(Math.abs));
        expect(m, k).toBeGreaterThan(0.5);
        expect(m, k).toBeLessThanOrEqual(1);
        expect(Math.abs(d.at(-1)!), k).toBeLessThan(1e-6);
        expect(loudness(k, v), k).toBeLessThanOrEqual(1);
      }
  });

  it('ball on ball is a short click with a woody knock under it', () => {
    const d = renderHit('ball', 2, RATE);
    const s = spectrum(d);
    expect(length(d)).toBeLessThan(45);
    expect(s.share(300, 1800)).toBeGreaterThan(0.45);
    expect(s.share(1800, 8000)).toBeGreaterThan(0.12);
    expect(s.share(0, 200)).toBeLessThan(0.05);
  });

  it('harder ball hits are louder and brighter, with a shorter contact', () => {
    expect(contactTime(6)).toBeLessThan(contactTime(0.5));
    expect(contactTime(1) * 1000).toBeCloseTo(0.39, 2);
    expect(loudness('ball', 4)).toBeGreaterThan(2 * loudness('ball', 0.5));
    expect(spectrum(renderHit('ball', 8, RATE)).centre).toBeGreaterThan(
      spectrum(renderHit('ball', 0.3, RATE)).centre + 100,
    );
  });

  it('a pot is a deep double thud, a cushion a dull one, both darker than the cue tip and the balls', () => {
    const c = Object.fromEntries(
      (['pocket', 'cushion', 'tip', 'ball'] as const).map((k) => [k, spectrum(renderHit(k, 2, RATE)).centre]),
    );
    expect(c.pocket).toBeLessThan(450);
    expect(c.cushion).toBeLessThan(450);
    expect(c.tip).toBeGreaterThan(c.pocket!);
    expect(c.ball).toBeGreaterThan(c.tip!);
    // The drop on to the cradle is a second, quieter hit after a gap.
    const d = renderHit('pocket', 2, RATE);
    const top = (a: number, b: number): number => Math.max(...d.slice(a * RATE, b * RATE).map(Math.abs));
    expect(top(0.08, 0.13)).toBeGreaterThan(1.5 * top(0.06, 0.075));
    expect(top(0.08, 0.13)).toBeLessThan(top(0, 0.03));
  });

  it('takes differ a little but are repeatable', () => {
    expect(renderHit('ball', 2, RATE, 1)).toEqual(renderHit('ball', 2, RATE, 1));
    expect(renderHit('ball', 2, RATE, 1)).not.toEqual(renderHit('ball', 2, RATE, 2));
    expect(renderRoom(RATE, 1)).not.toEqual(renderRoom(RATE, 2));
  });
});
