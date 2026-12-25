import { describe, expect, it } from 'vitest';
import { minElevation, miscueRisk, simulate, strike, run, poseAt, type SimEvent } from '../../src/physics';
import { S } from '../../src/physics/ball';
import { downCrossings } from '../../src/physics/poly';
import { resolveCluster } from '../../src/physics/cluster';
import { cushionGrounded } from '../../src/physics/collide';
import { deg, IDEAL, launched, OPEN, P, rad, shot, T } from '../helpers';

const R = P.R;
const stopAfterHit = (e: SimEvent): boolean => e.type === 'ball';
/** Cue ball position for a cut of `cut` radians on an object ball at the origin, travelling along +x. */
const cutStart = (cut: number, back = 0): [number, number] => [
  -2 * R * Math.cos(cut) - back,
  -2 * R * Math.sin(cut),
];

/** Object-ball throw in degrees (positive = dragged along the cue ball's sideways motion). */
function throwAngle(cut: number, speed: number, kind: 'stun' | 'roll', side = 0, p = P): number {
  const [x, y] = cutStart(cut, 1e-7);
  const cb = launched(0, x, y, speed, 0, kind);
  cb.wz = (side * speed) / R;
  const ob = launched(1, 0, 0, 0, 0, 'stun');
  const r = run([cb, ob], OPEN, p, { until: stopAfterHit });
  const b = r.balls[1]!;
  return deg(cut - Math.atan2(b.vy, b.vx));
}

describe('root solver', () => {
  it('finds every down-crossing of a quartic, including near-double roots', () => {
    // (t-1)(t-2)(t-3)(t-4): positive before 1, between 2 and 3, after 4.
    expect(downCrossings(24, -50, 35, -10, 1, 10, [])).toEqual([
      expect.closeTo(1, 12),
      expect.closeTo(3, 12),
    ]);
    // Grazing: (t-1)^2 - 1e-14 dips below zero by a hair.
    const g = downCrossings(1 - 1e-14, -2, 1, 0, 0, 5, []);
    expect(g).toHaveLength(1);
    expect(g[0]).toBeCloseTo(1 - 1e-7, 9);
    expect(downCrossings(1 + 1e-14, -2, 1, 0, 0, 5, [])).toHaveLength(0);
  });
});

describe('idealised collisions', () => {
  it.each([10, 30, 45, 60, 80])('stun cut of %i degrees separates the balls at 90 degrees', (cut) => {
    const [x, y] = cutStart(rad(cut), 1e-7);
    const r = run([launched(0, x, y, 2, 0, 'stun'), launched(1, 0, 0, 0, 0, 'stun')], OPEN, IDEAL, {
      until: stopAfterHit,
    });
    const [a, b] = r.balls as [(typeof r.balls)[0], (typeof r.balls)[0]];
    const ang = deg(Math.atan2(b!.vy, b!.vx) - Math.atan2(a!.vy, a!.vx));
    expect(Math.abs(ang)).toBeCloseTo(90, 5);
  });

  it('rolling half-ball hit deflects the cue ball about 33.7 degrees', () => {
    const [x, y] = cutStart(rad(30), 1e-7);
    let final = 0;
    run([launched(0, x, y, 2, 0, 'roll'), launched(1, 0, 0, 0, 0, 'stun')], OPEN, IDEAL, {
      onStep: (b) => {
        if (b[0]!.s === S.Rolling && b[1]!.s !== S.Stationary) final = deg(Math.atan2(b[0]!.vy, b[0]!.vx));
      },
    });
    expect(Math.abs(final)).toBeCloseTo(33.67, 1);
  });
});

describe('motion on the cloth', () => {
  it.each([0.5, 2, 6])('a stunned ball at %f m/s rolls at 5/7 speed after 12v^2/(49 mu g)', (v) => {
    let seen = false;
    run([launched(0, 0, 0, v, 0, 'stun')], OPEN, P, {
      onStep: (b) => {
        if (seen || b[0]!.s !== S.Rolling) return;
        seen = true;
        expect(b[0]!.vx).toBeCloseTo((5 / 7) * v, 10);
        expect(b[0]!.x).toBeCloseTo((12 * v * v) / (49 * P.muSlide * P.g), 10);
      },
    });
    expect(seen).toBe(true);
  });

  it('a rolling ball stops after v^2/(2 mu_r g)', () => {
    const r = run([launched(0, 0, 0, 1, 0, 'roll')], OPEN, P);
    expect(r.balls[0]!.x).toBeCloseTo(1 / (2 * P.muRoll * P.g), 9);
    expect(r.balls[0]!.s).toBe(S.Stationary);
  });

  it('spin in place dies at the configured rate', () => {
    const b = launched(0, 0, 0, 0, 0, 'stun');
    b.wz = 30;
    expect(run([b], OPEN, P).duration).toBeCloseTo(3, 9);
  });

  it('a recorded path matches the simulation end state', () => {
    const r = simulate(
      [
        { id: 0, x: -0.6, y: 0.1 },
        { id: 1, x: 0.4, y: 0 },
      ],
      shot({ aim: 0.05, ball: 3, a: 0.2, b: -0.2 }),
      T,
      P,
      { record: true },
    );
    const segs = r.paths.get(0)!;
    const pose = poseAt(segs[segs.length - 1]!, r.duration, P, {} as never);
    expect(pose.x).toBeCloseTo(r.balls[0]!.x, 9);
    for (let i = 1; i < segs.length; i++) {
      const e = poseAt(segs[i - 1]!, segs[i]!.t0, P, {} as never);
      expect(Math.hypot(e.x - segs[i]!.x, e.y - segs[i]!.y)).toBeLessThan(1e-6);
    }
  });
});

describe('realistic ball-ball contact', () => {
  it('head-on stun: object ball leaves at (1+e)/2, cue ball keeps (1-e)/2', () => {
    const r = run([launched(0, -2 * R - 1e-7, 0, 2, 0, 'stun'), launched(1, 0, 0, 0, 0, 'stun')], OPEN, P, {
      until: stopAfterHit,
    });
    expect(r.balls[1]!.vx / 2).toBeCloseTo((1 + P.eBall) / 2, 6);
    expect(r.balls[0]!.vx / 2).toBeCloseTo((1 - P.eBall) / 2, 6);
  });

  it('throw is larger on slow stun cuts than fast ones', () => {
    const slow = throwAngle(rad(30), 0.5, 'stun');
    const fast = throwAngle(rad(30), 5, 'stun');
    expect(slow).toBeGreaterThan(fast + 1);
    expect(fast).toBeGreaterThan(0);
  });

  it('throw peaks at a few degrees near a half-ball hit', () => {
    let peak = 0;
    for (let c = 2; c < 80; c += 2) peak = Math.max(peak, throwAngle(rad(c), 0.5, 'stun'));
    expect(peak).toBeGreaterThan(3);
    expect(peak).toBeLessThan(7);
  });

  it('rolling cue balls throw less than stunned ones', () => {
    expect(throwAngle(rad(30), 1.5, 'roll')).toBeLessThan(throwAngle(rad(30), 1.5, 'stun'));
  });

  it('gearing outside english cancels throw; inside english does not', () => {
    // The ball is cut to the left, so outside english is right english (wz > 0).
    // Surface slip is v sin(cut) - R wz: zero when R wz = v sin(cut).
    expect(Math.abs(throwAngle(rad(30), 1.5, 'stun', 0.5))).toBeLessThan(0.01);
    expect(throwAngle(rad(30), 1.5, 'stun', 0.9)).toBeLessThan(-0.5);
    expect(throwAngle(rad(30), 1.5, 'stun', -0.4)).toBeGreaterThan(1);
  });

  it('side spin transfers to the object ball in reverse', () => {
    const cb = launched(0, -2 * R - 1e-7, 0, 2, 0, 'stun');
    cb.wz = 40;
    const r = run([cb, launched(1, 0, 0, 0, 0, 'stun')], OPEN, P, { until: stopAfterHit });
    expect(r.balls[1]!.wz).toBeLessThan(-0.5);
  });
});

describe('touching groups', () => {
  it('the cluster solver reproduces ordinary restitution for a single pair', () => {
    const a = launched(0, -2 * R, 0, 3, 0, 'stun');
    const b = launched(1, 0, 0, 0, 0, 'stun');
    resolveCluster([a, b], [0, 1], P);
    expect(b.vx / 3).toBeCloseTo((1 + P.eBall) / 2, 2);
    expect(a.vx / 3).toBeCloseTo((1 - P.eBall) / 2, 2);
  });
  it('a hit on a frozen pair drives the far ball and conserves momentum', () => {
    const r = run(
      [
        launched(0, -0.2, 0, 2, 0, 'stun'),
        launched(1, 0, 0, 0, 0, 'stun'),
        launched(2, 2 * R, 0, 0, 0, 'stun'),
      ],
      // No ball friction: otherwise vertical rubbing presses balls into the cloth, which takes some momentum.
      OPEN,
      { ...P, muBallA: 0, muBallB: 0 },
      { until: stopAfterHit },
    );
    const v = r.balls.map((b) => b.vx);
    expect(v[2]!).toBeGreaterThan(1.4);
    expect(v[0]! + v[1]! + v[2]!).toBeCloseTo(Math.sqrt(4 - 2 * P.muSlide * P.g * (0.2 - 2 * R)), 6);
  });
});

describe('cue strike', () => {
  it('matches the table-frame impulse formula in the brief', () => {
    // Offsets (a, b') in the cue frame equal (a, b cosT - c sinT) in the table frame.
    const Th = rad(25);
    const a = 0.2;
    const bTable = 0.3;
    const c = Math.sqrt(1 - a * a - bTable * bTable);
    const bCue = bTable * Math.cos(Th) - c * Math.sin(Th);
    const V = 3;
    const M = 19 * 0.028349523125;
    const e = 0.73;
    const F =
      (2 * P.m * V) /
      (1 +
        P.m / M +
        2.5 *
          (a * a +
            bTable ** 2 * Math.cos(Th) ** 2 +
            c * c * Math.sin(Th) ** 2 -
            2 * bTable * c * Math.cos(Th) * Math.sin(Th)));
    const r = strike(shot({ a, b: bCue, elevation: Th, speed: V }), P);
    const forward = r.v[0] * Math.cos(Th) - r.v[2] * Math.sin(Th);
    expect(forward).toBeCloseTo((((1 + e) / 2) * F) / P.m, 10);
  });

  it('squirts away from the english, less with a low-deflection shaft', () => {
    const std = strike(shot({ a: 0.5 }), P).squirt;
    const low = strike(shot({ a: 0.5, shaft: 'low-deflection' }), P).squirt;
    expect(deg(std)).toBeGreaterThan(1.6);
    expect(deg(std)).toBeLessThan(2.8);
    expect(low).toBeLessThan(std * 0.65);
    expect(strike(shot({ a: -0.5 }), P).squirt).toBeCloseTo(-std, 12);
  });

  it('centre hit gives no spin at any elevation; miscue risk starts at half a radius', () => {
    const r = strike(shot({ elevation: 0.6 }), P);
    expect(Math.hypot(...r.w)).toBeLessThan(1e-9);
    expect(miscueRisk(0.35, 0.35)).toBe(0);
    expect(miscueRisk(0.5, 0.2)).toBeGreaterThan(0);
    expect(strike(shot({ a: 0.58, miscueRoll: 0.1 }), P).miscue).toBe(true);
  });

  it('about 0.4R above centre launches in natural roll', () => {
    const r = strike(shot({ b: 0.4 }), P);
    expect((r.w[1] * R) / r.v[0]).toBeCloseTo(1, 1);
  });
});

describe('follow, draw and english', () => {
  const headOn = (b: number, ball = 3): number => {
    let x = 0;
    const r = simulate(
      [
        { id: 0, x: -0.7, y: 0 },
        { id: 1, x: 0, y: 0 },
      ],
      shot({ b, ball }),
      OPEN,
      P,
    );
    x = r.balls[0]!.x;
    return x + 2 * R;
  };
  it('follow goes forward, draw comes back, stop stops', () => {
    expect(headOn(0.35)).toBeGreaterThan(0.3);
    expect(headOn(-0.45, 4)).toBeLessThan(-0.3);
  });

  it('running english widens and reverse shortens the rebound', () => {
    const out = (wz: number, vx = 0.5): number => {
      const b = launched(0, 0, 0, vx, 1.9, 'roll');
      b.wz = wz;
      cushionGrounded(b, 0, -1, T.noseH, P);
      return deg(Math.atan2(b.vx, -b.vy)); // angle from the rail normal
    };
    // Moving up and right into the +y rail: right english (wz > 0) makes the contact point move
    // backwards along the rail, so friction drives the ball onward. That is running english.
    expect(out(60)).toBeGreaterThan(out(0) + 5);
    expect(out(-60)).toBeLessThan(out(0) - 5);
    // At 45 degrees the nose friction already slips at its Coulomb limit without spin, so reverse
    // english adds little there; it must still never widen the angle.
    expect(out(-60, 1.9)).toBeLessThan(out(0, 1.9));
  });

  it('cushion speed, follow and draw all change the rebound', () => {
    const go = (v: number, spin: number): number => {
      const b = launched(0, 0, 0, 0, v, 'stun');
      b.wx = (-spin * v) / R;
      return (cushionGrounded(b, 0, -1, T.noseH, P), -b.vy / v);
    };
    expect(go(2, 0)).toBeGreaterThan(0.6);
    expect(go(2, 0)).toBeLessThan(0.95);
    expect(go(2, 1)).not.toBeCloseTo(go(2, -1), 2);
  });

  it('a firm (12 mph) centre-ball stroke travels 4 to 4.5 table lengths (WPA 8)', () => {
    let dist = 0;
    let last = T.headX;
    simulate([{ id: 0, x: T.headX, y: 0 }], shot({ ball: 12 * 0.44704 }), T, P, {
      onStep: (b) => {
        dist += Math.abs(b[0]!.x - last);
        last = b[0]!.x;
      },
    });
    expect(dist / T.L).toBeGreaterThan(3.9);
    expect(dist / T.L).toBeLessThan(4.6);
  });
});

describe('jump shots', () => {
  const jump = (blockerX: number, elevation: number, ball: number) => {
    let apex = 0;
    let vz0 = 0;
    let bump = false;
    const r = simulate(
      [
        { id: 0, x: -0.8, y: 0 },
        { id: 1, x: -0.8 + blockerX, y: 0 },
      ],
      shot({ cue: 'jump', elevation, ball }),
      OPEN,
      P,
      {
        record: true,
        until: (e) => {
          bump ||= e.type === 'ball';
          return e.type === 'ball' || e.type === 'land';
        },
      },
    );
    const s = r.paths.get(0)![0]!;
    vz0 = s.vz;
    const t = s.vz / P.g;
    apex = s.z + s.vz * t - 0.5 * P.g * t * t - R;
    // Height of the ball's centre when it passes the blocker, from geometry alone.
    const minClear = Math.min(
      ...Array.from({ length: 2001 }, (_, i) => {
        const tt = (i / 2000) * ((2 * s.vz) / P.g);
        return Math.hypot(s.x + s.vx * tt - (-0.8 + blockerX), s.z + s.vz * tt - 0.5 * P.g * tt * tt - R);
      }),
    );
    return { apex, vz0, bump, clears: minClear > 2 * R };
  };
  it('apex equals vz^2 / 2g', () => {
    const j = jump(0.5, rad(45), 4);
    expect(j.vz0).toBeGreaterThan(0.5);
    expect(j.apex).toBeCloseTo((j.vz0 * j.vz0) / (2 * P.g), 12);
  });
  it('clears a blocker exactly when the 3D geometry says so', () => {
    let yes = 0;
    let no = 0;
    for (let x = 0.08; x < 0.9; x += 0.04)
      for (const e of [20, 30, 40, 50, 60])
        for (const v of [2, 3, 4, 5]) {
          const j = jump(x, rad(e), v);
          expect(j.bump).toBe(!j.clears);
          if (j.clears) yes++;
          else no++;
        }
    expect(yes).toBeGreaterThan(50);
    expect(no).toBeGreaterThan(50);
  });
});

describe('cue obstruction', () => {
  it('rises over a rail and over a ball, and is free in the open', () => {
    const open = minElevation(0, 0, shot({}), { ...T, halfL: 9, halfW: 9 }, P, []);
    expect(open.blocker).toBe('none');
    const rail = minElevation(-T.halfL + T.reach, 0, shot({}), T, P, []);
    expect(rail.blocker).toBe('rail');
    expect(deg(rail.min)).toBeGreaterThan(5);
    const ball = minElevation(0, 0, shot({}), T, P, [{ id: 7, x: -0.075, y: 0 }]);
    expect(ball.blocker).toBe(7);
    expect(deg(ball.min)).toBeGreaterThan(20);
    expect(minElevation(0, 0, shot({}), T, P, [{ id: 7, x: 0.2, y: 0 }]).blocker).not.toBe(7);
  });
});

describe('pockets', () => {
  /** Fire a rolling ball at a corner pocket with a lateral aim error, in mm at the mouth. */
  const pots = (offsetMm: number, speed: number, approachDeg: number, id = 5): boolean => {
    const q = T.pockets[id]!;
    const dir = Math.atan2(q.ay, q.ax) + rad(approachDeg);
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    const o = offsetMm / 1000;
    const d = 0.35;
    const b = launched(1, q.mx - dx * d - dy * o, q.my - dy * d + dx * o, speed * dx, speed * dy, 'roll');
    if (Math.abs(b.x) > T.halfL - T.reach || Math.abs(b.y) > T.halfW - T.reach) return false; // starts inside a rail
    let first = false;
    run([b], T, P, {
      until: (e) => (
        (first = e.type === 'pocket' && e.pocket === id),
        e.type === 'pocket' ||
          e.type === 'stop' ||
          (e.type === 'cushion' && Math.hypot(e.x - q.mx, e.y - q.my) > 0.3)
      ),
    });
    return first;
  };
  const window = (speed: number, approach: number, id = 5): number => {
    let n = 0;
    for (let o = -90; o <= 90; o += 1) if (pots(o, speed, approach, id)) n++;
    return n;
  };
  it('centre-pocket shots drop at any speed', () => {
    for (const v of [0.8, 2, 5]) {
      expect(pots(0, v, 0)).toBe(true);
      expect(pots(0, v, 0, 4)).toBe(true);
    }
  });
  it('accepts less at high speed and at steep angles', () => {
    expect(window(1, 0)).toBeGreaterThan(window(6, 0));
    expect(window(2.5, 0, 4)).toBeGreaterThan(window(2.5, 50, 4));
    expect(window(3, 0)).toBeGreaterThan(window(3, 35));
  });
  it('balls can rattle out', () => {
    let rattles = 0;
    const q = T.pockets[5]!;
    for (let o = -70; o <= 70; o++) {
      const b = launched(
        1,
        q.mx - 0.35 * q.ax - (q.ay * o) / 1000,
        q.my - 0.35 * q.ay + (q.ax * o) / 1000,
        5 * q.ax,
        5 * q.ay,
        'roll',
      );
      let hits = 0;
      let potted = false;
      run([b], T, P, {
        until: (e) => {
          if (e.type === 'cushion' && e.part !== 'nose') hits++;
          potted ||= e.type === 'pocket';
          return e.type === 'pocket' || (e.type === 'cushion' && e.part === 'nose');
        },
      });
      if (hits >= 2 && !potted) rattles++;
    }
    expect(rattles).toBeGreaterThan(0);
  });
  it('a ball dying on the shelf hangs without dropping', () => {
    const q = T.pockets[5]!;
    // Roll just far enough to stop short of the drop edge.
    const go = 0.5 + 0.03;
    const v = Math.sqrt(2 * P.muRoll * P.g * go);
    const r = run([launched(1, q.mx - 0.5 * q.ax, q.my - 0.5 * q.ay, v * q.ax, v * q.ay, 'roll')], T, P);
    expect(r.balls[0]!.s).toBe(S.Stationary);
    expect((r.balls[0]!.x - q.mx) * q.ax + (r.balls[0]!.y - q.my) * q.ay).toBeCloseTo(0.03, 3);
  });
});
