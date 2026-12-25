import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { energy, simulate, type BallPos, type Shot } from '../../src/physics';
import { S, type Ball } from '../../src/physics/ball';
import { P, shot, T } from '../helpers';

const RUNS = Number(process.env.FC_RUNS ?? 1500);
const R = P.R;

/** Random legal layout: rejection-sampled positions, plus occasional frozen pairs. */
const layout = (min: number, max: number): fc.Arbitrary<BallPos[]> =>
  fc
    .array(
      fc.record({
        u: fc.double({ min: -1, max: 1, noNaN: true }),
        v: fc.double({ min: -1, max: 1, noNaN: true }),
        frozen: fc.boolean(),
        ang: fc.double({ min: 0, max: 6.28, noNaN: true }),
      }),
      { minLength: min, maxLength: max },
    )
    .map((raw) => {
      const out: BallPos[] = [];
      const mx = T.halfL - R - 0.001;
      const my = T.halfW - R - 0.001;
      for (const q of raw) {
        let x = q.u * mx;
        let y = q.v * my;
        const prev = out[out.length - 1];
        if (q.frozen && prev) {
          x = prev.x + 2 * R * Math.cos(q.ang);
          y = prev.y + 2 * R * Math.sin(q.ang);
        }
        const corner = Math.abs(x) > T.halfL - 0.16 && Math.abs(y) > T.halfW - 0.16;
        const ok =
          Math.abs(x) <= mx &&
          Math.abs(y) <= my &&
          !corner &&
          out.every((o) => Math.hypot(o.x - x, o.y - y) >= 2 * R - 1e-12);
        if (ok) out.push({ id: out.length, x, y });
      }
      return out;
    })
    .filter((l) => l.length >= 1);

const anyShot: fc.Arbitrary<Shot> = fc
  .record({
    aim: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
    elevation: fc.oneof(fc.constant(0.02), fc.double({ min: 0, max: 1.4, noNaN: true })),
    ball: fc.double({ min: 0.2, max: 11, noNaN: true }),
    r: fc.double({ min: 0, max: 0.6, noNaN: true }),
    q: fc.double({ min: 0, max: 6.28, noNaN: true }),
    cue: fc.constantFrom('playing' as const, 'break' as const, 'jump' as const),
    miscueRoll: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map(({ r, q, ...s }) => shot({ ...s, a: r * Math.cos(q), b: r * Math.sin(q) }));

const finite = (b: Ball): boolean =>
  [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz].every(Number.isFinite);

function check(balls: BallPos[], s: Shot): void {
  let prev = Infinity;
  const r = simulate(balls, s, T, P, {
    onStep: (list, t, e) => {
      // A ball in a pocket that has rubbed the facing on its way down sits below its free-fall energy, so
      // its balance relative to the cloth can be negative. Floor each such ball at zero: it can never give
      // that deficit back, and removing it must not look like a gain.
      const E = list.reduce(
        (sum, b) => sum + (b.s === S.Falling ? Math.max(0, energy(b, P)) : energy(b, P)),
        0,
      );
      // Allowance: the documented minimum-separation speed, V_SEP, can add at most ~1e-7 J per contact.
      if (E > prev + 2e-7) throw new Error(`energy rose by ${E - prev} J at t=${t} (${JSON.stringify(e)})`);
      prev = E;
      for (let i = 0; i < list.length; i++) {
        const a = list[i]!;
        if (!finite(a)) throw new Error(`non-finite ball ${a.id}`);
        if (a.s >= S.Pocketed) continue;
        if (a.s < S.Airborne && a.floor === 0) {
          // On the bed: inside the noses, or inside a pocket opening.
          const out = Math.max(Math.abs(a.x) - T.halfL, Math.abs(a.y) - T.halfW) + T.reach;
          const nearPocket = T.pockets.some((q) => Math.hypot(a.x - q.hx, a.y - q.hy) < q.hr + 0.075);
          if (out > 1e-6 && !nearPocket) throw new Error(`ball ${a.id} escaped at ${a.x},${a.y}`);
        }
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]!;
          if (b.s >= S.Pocketed) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
          if (d < 2 * R - 2e-6)
            throw new Error(`overlap ${2 * R - d} between ${a.id} (${a.s}) and ${b.id} (${b.s}) at t=${t}`);
        }
      }
    },
  });
  if (r.truncated) throw new Error('did not terminate');
  for (const b of r.balls)
    if (b.s !== S.Stationary && b.s < S.Pocketed) throw new Error(`ball ${b.id} still ${b.s}`);
}

describe('simulation invariants', () => {
  it('level and elevated shots into few balls', async () => {
    await fc.assert(fc.property(layout(1, 4), anyShot, check), { numRuns: RUNS });
  });
  it('full tables', async () => {
    await fc.assert(fc.property(layout(8, 22), anyShot, check), { numRuns: RUNS });
  });
  it('identical inputs give identical results', async () => {
    await fc.assert(
      fc.property(layout(2, 10), anyShot, (b, s) => {
        expect(simulate(b, s, T, P).events).toEqual(simulate(b, s, T, P).events);
      }),
      { numRuns: RUNS / 5 },
    );
  });
  it('mirrored layouts give mirrored results', async () => {
    await fc.assert(
      fc.property(layout(1, 3), anyShot, (b, s) => {
        const run = (l: BallPos[], q: Shot) => {
          const r = simulate(l, q, T, P, { maxEvents: 60 });
          return r.balls;
        };
        const one = run(b, s);
        const two = run(
          b.map((o) => ({ ...o, y: -o.y })),
          { ...s, aim: -s.aim, a: -s.a },
        );
        const contacts = simulate(b, s, T, P).events.filter((e) => e.type === 'ball').length;
        // Each ball contact magnifies rounding error roughly 50-fold; compare only while that stays small.
        fc.pre(contacts <= 4);
        one.forEach((o, i) => {
          expect(two[i]!.x).toBeCloseTo(o.x, 4);
          expect(two[i]!.y).toBeCloseTo(-o.y, 4);
        });
      }),
      { numRuns: RUNS / 2 },
    );
  });
});
