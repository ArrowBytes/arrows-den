import { describe, expect, it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
import { advise, nextTargets, type CoachRequest } from '../../src/coach/advise';
import { potted } from '../../src/coach/aim';
import { explain } from '../../src/coach/explain';
import { makeRng, simulate, cueSpeedFor, type BallPos } from '../../src/physics';
import { randomLayout } from '../../src/state/layouts';
import { P, T } from '../helpers';

const log = process.env.COACH_LOG;
if (log) writeFileSync(log, '');
const ask = (balls: BallPos[], o: Partial<CoachRequest> = {}): ReturnType<typeof advise> => {
  const ids = balls.map((b) => b.id).filter((i) => i > 0);
  const q: CoachRequest = {
    balls,
    mode: 'nine',
    targets: [Math.min(...ids)],
    opponent: [Math.min(...ids)],
    breaking: false,
    place: 'none',
    canPushOut: false,
    skill: 'intermediate',
    shaft: 'standard',
    ...o,
  };
  const t0 = performance.now();
  const a = advise(q, T, P);
  if (log) {
    appendFileSync(
      log,
      `\n[${o.skill ?? ''} ${o.place ?? ''} ${(performance.now() - t0).toFixed(0)} ms, ${a.tried} sims]\n`,
    );
    a.shots.forEach((s, i) => {
      const e = explain(s);
      if (i) appendFileSync(log, `  alt: ${e.title} ${s.value.toFixed(2)} ${s.chance.toFixed(2)}\n`);
      else
        appendFileSync(
          log,
          `${e.title} ${e.hit} ${e.stroke} ${e.next} ${e.risk ?? ''} v=${s.value.toFixed(2)}\n`,
        );
    });
  }
  return a;
};

describe('coach', () => {
  it('finds an obvious pot, and its aim really pots the ball', () => {
    const balls = [
      { id: 0, x: 0.3, y: 0 },
      { id: 3, x: 0.8, y: 0.25 },
      { id: 4, x: 0.2, y: -0.4 },
    ];
    const s = ask(balls).shots[0]!;
    expect(s).toMatchObject({ kind: 'pot', ball: 3 });
    expect(s.chance).toBeGreaterThan(0.6);
    const r = simulate(
      balls,
      { ...s.input, speed: cueSpeedFor(s.input.speed, s.input.cue, P), shaft: 'standard' },
      T,
      P,
    );
    expect(potted(r, 3, s.pocket)).toBe(true);
    expect(r.balls.find((b) => b.id === 0)!.s).toBe(0);
  });
  it('takes the winning combination on the 9 when it hangs in the pocket', () => {
    const balls = [
      { id: 0, x: 0.55, y: 0.1 },
      { id: 2, x: 0.95, y: 0.4 },
      { id: 9, x: 1.19, y: 0.555 },
      { id: 5, x: -0.9, y: -0.3 },
    ];
    const s = ask(balls).shots[0]!;
    expect(s).toMatchObject({ kind: 'combination', ball: 2, pots: 9, wins: true });
  });
  it('handles a hidden ball without giving up', () => {
    const balls = [
      { id: 0, x: -0.6, y: 0 },
      { id: 5, x: -0.1, y: 0 },
      { id: 6, x: -0.1, y: 0.058 },
      { id: 7, x: -0.1, y: -0.058 },
      { id: 1, x: 0.7, y: 0 },
    ];
    const a = ask(balls);
    expect(a.shots.length).toBeGreaterThan(0);
    expect(['kick', 'jump', 'safety']).toContain(a.shots[0]!.kind);
  });
  it('uses ball in hand, and respects the kitchen', () => {
    const balls = [
      { id: 0, x: -0.7, y: 0 },
      { id: 1, x: 0.4, y: 0.3 },
      { id: 2, x: 0.9, y: -0.2 },
    ];
    const s = ask(balls, { place: 'table' }).shots[0]!;
    expect(s.place).not.toBeNull();
    const without = ask(balls).shots[0]!;
    expect(s.value).toBeGreaterThan(without.value);
    expect(s.kind).toBe('pot');
    expect(s.chance).toBeGreaterThan(0.75);
    const k = ask(balls, { place: 'kitchen' }).shots[0]!;
    expect(k.place!.x).toBeLessThanOrEqual(T.headX);
  });
  it('knows which balls come next', () => {
    const b = [0, 3, 8, 11, 12].map((id) => ({ id, x: 0, y: 0 }));
    expect(nextTargets({ mode: 'eight', targets: [3, 11] }, b, 14)).toEqual([11, 12]);
    expect(
      nextTargets(
        { mode: 'eight', targets: [3] },
        b.filter((q) => q.id !== 3),
        3,
      ),
    ).toEqual([8]);
    expect(nextTargets({ mode: 'nine', targets: [3] }, b, null)).toEqual([3]);
  });
  it('always has sound advice for random tables, within budget', () => {
    const rng = makeRng(4);
    let slow = 0;
    for (let i = 0; i < 24; i++) {
      const eight = i % 4 === 3;
      const n = eight ? 9 + (i % 5) : 2 + (i % 8);
      const balls = randomLayout([0, ...Array.from({ length: n }, (_, k) => k + 1)], T, P, rng);
      const skill = (['beginner', 'intermediate', 'advanced', 'pro'] as const)[i % 4]!;
      const legal = balls.map((b) => b.id).filter((k) => k > 0 && k < 8);
      const t0 = performance.now();
      const a = ask(
        balls,
        eight ? { mode: 'eight', targets: legal.length ? legal : [8], opponent: [8], skill } : { skill },
      );
      slow = Math.max(slow, performance.now() - t0);
      expect(a.shots.length).toBeGreaterThan(0);
      for (const s of a.shots) {
        expect(s.value).toBeGreaterThanOrEqual(0);
        expect(s.value).toBeLessThanOrEqual(1);
        const e = explain(s);
        for (const line of [e.title, e.hit, e.stroke, e.next, e.risk ?? ''])
          expect(line).not.toMatch(/undefined|NaN|null| {2}/);
      }
    }
    expect(slow).toBeLessThan(6000);
  });
});
