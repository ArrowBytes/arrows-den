import { describe, expect, it } from 'vitest';
import { makeRng, simulate } from '../../src/physics';
import { marginOfError, pocketTarget, potted, solveAim } from '../../src/coach/aim';
import { decodeLayout, encodeLayout, randomLayout, sanitize } from '../../src/state/layouts';
import { P, shot, T, rad } from '../helpers';

describe('aim solver', () => {
  it('pots across cuts, spins and speeds, compensating for throw, squirt and swerve', () => {
    let made = 0;
    let n = 0;
    const q = T.pockets[5]!;
    const { x, y } = pocketTarget(q);
    for (const cut of [-55, -30, -10, 0, 15, 40, 60])
      for (const a of [-0.35, 0, 0.35])
        // Fast enough that even the thin cuts have the legs to reach the pocket.
        for (const ball of [2.6, 3.6]) {
          const ob = { id: 1, x: 0.7, y: 0.1 };
          const line = Math.atan2(y - ob.y, x - ob.x);
          const d = line - rad(cut);
          const cue = { id: 0, x: ob.x - 0.6 * Math.cos(d), y: ob.y - 0.6 * Math.sin(d) };
          if (Math.abs(cue.y) > T.halfW - 0.05) continue;
          const s = shot({ a, ball, elevation: rad(3) });
          const r = solveAim([cue, ob], s, 1, x, y, T, P);
          n++;
          expect(r).not.toBeNull();
          if (potted(simulate([cue, ob], { ...s, aim: r!.aim }, T, P), 1, 5)) made++;
        }
    expect(n).toBeGreaterThan(30);
    expect(made).toBe(n);
  });
  it('margin shrinks with distance', () => {
    const q = T.pockets[5]!;
    const g = pocketTarget(q);
    const m = (d: number): number => {
      const ob = { id: 1, x: g.x - d * q.ax, y: g.y - d * q.ay };
      const cue = { id: 0, x: ob.x - 0.3 * q.ax, y: ob.y - 0.3 * q.ay };
      const r = marginOfError([cue, ob], shot({ ball: 2, aim: Math.atan2(q.ay, q.ax) }), 1, 5, T, P)!;
      return r.left + r.right;
    };
    expect(m(0.2)).toBeGreaterThan(1.5 * m(0.5));
  });
});

describe('layouts', () => {
  it('round-trips a share code to 0.1 mm and rejects junk', () => {
    const l = randomLayout([0, 1, 2, 3, 9, 15], T, P, makeRng(4));
    const back = decodeLayout(encodeLayout(l, T), T)!;
    back.forEach((b, i) => {
      expect(b.id).toBe(l[i]!.id);
      expect(Math.abs(b.x - l[i]!.x)).toBeLessThan(1e-4);
      expect(Math.abs(b.y - l[i]!.y)).toBeLessThan(1e-4);
    });
    for (const bad of ['', '1', '1zzz', '2' + '0'.repeat(7), '1' + '0abcdef'.repeat(2), '<script>'])
      expect(decodeLayout(bad, T)).toBeNull();
    expect(
      sanitize(
        [
          { id: 0, x: 0, y: 0 },
          { id: 1, x: 0.01, y: 0 },
        ],
        T,
        P,
      )[1]!.x,
    ).toBeGreaterThan(0.057);
  });
});
