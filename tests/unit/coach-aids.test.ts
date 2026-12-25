import { describe, expect, it } from 'vitest';
import { analyseShot } from '../../src/coach/analysis';
import { ghostAim, solveAim, potted, pocketTarget } from '../../src/coach/aim';
import { cornerFive, diamondAt, mirrorPath, runSystem } from '../../src/coach/diamonds';
import { curveAmount, describeFlight } from '../../src/coach/flight';
import { positionQuality, quickPot } from '../../src/coach/position';
import { landingArea, withError } from '../../src/coach/skill';
import { makeRng, simulate } from '../../src/physics';
import { P, T, rad, shot } from '../helpers';

const cue = (x: number, y: number) => ({ id: 0, x, y });

describe('jump description', () => {
  const s = shot({ ball: 5, elevation: rad(45), b: 0, cue: 'jump' });
  it('agrees with the ballistic law for apex and range', () => {
    const balls = [cue(-0.8, 0)];
    const r = simulate(balls, s, T, P, { record: true });
    const f = describeFlight(balls, r, P)!;
    const v = r.paths.get(0)!.find((q) => q.vz > 0)!;
    expect(f.apex).toBeCloseTo(v.vz ** 2 / (2 * P.g), 4);
    expect(f.landing).not.toBeNull();
    expect(f.landing! - Math.hypot(v.x + 0.8, v.y)).toBeCloseTo((2 * v.vz * Math.hypot(v.vx, v.vy)) / P.g, 3);
  });
  it('reports the gap to a blocking ball, positive exactly when it is cleared', () => {
    for (const d of [0.12, 0.2, 0.3, 0.5, 0.7]) {
      const balls = [cue(-0.8, 0), { id: 5, x: -0.8 + d, y: 0 }];
      const r = simulate(balls, s, T, P, { record: true });
      const f = describeFlight(balls, r, P);
      const hit = r.events.some((e) => e.type === 'ball' && f && e.t <= f.profile.length && e.t < 0.6);
      const o = f?.obstacles.find((q) => q.id === 5);
      if (o && o.clearance > 0.002)
        expect(
          hit &&
            r.events.findIndex((e) => e.type === 'ball') <
              r.events.findIndex((e) => e.type === 'land' && e.ball === 0),
        ).toBe(false);
      if (o && o.clearance < -1e-4) expect(hit).toBe(true);
    }
  });
  it('is silent for a level shot', () => {
    const balls = [cue(-0.8, 0)];
    expect(describeFlight(balls, simulate(balls, shot({ ball: 2 }), T, P, { record: true }), P)).toBeNull();
  });
});

describe('curve', () => {
  it('bends toward the side the tip hits', () => {
    const balls = [cue(-0.8, 0)];
    const bow = (a: number): number => {
      const s = shot({ ball: 2.4, elevation: rad(35), a });
      const r = simulate(balls, s, T, P, { record: true });
      return curveAmount(r, r.strike!.squirt, 0.8);
    };
    expect(bow(0.35)).toBeLessThan(-0.01);
    expect(bow(-0.35)).toBeCloseTo(-bow(0.35), 9);
    expect(Math.abs(bow(0))).toBeLessThan(1e-9);
  });
});

describe('diamond systems', () => {
  it('mirror paths turn at equal angles', () => {
    const q = mirrorPath([-0.5, -0.2], [0.6, 0.1], ['left'], T)!;
    const a = Math.atan2(q[1]![1] - q[0]![1], q[1]![0] - q[0]![0]);
    const b = Math.atan2(q[1]![1] - q[2]![1], q[2]![0] - q[1]![0]);
    expect(a).toBeCloseTo(b, 9);
    expect(diamondAt([0, 0.6], 'left', T)).toBeCloseTo(4);
  });
  it('corner-five from the corner to third-rail diamond 2 is aimed at diamond 3', () => {
    // The best known worked example: cue-ball number 5, arrive at 2, so 5 - 2 = 3.
    const y3 = T.halfW - T.reach;
    const from: [number, number] = [-T.halfL + 0.05, y3 - 0.03];
    const q = cornerFive(from, [T.halfL - 2 * (T.L / 8) - 0.02, y3 - 0.05], 'right', 'foot', T)!;
    const n = (T.halfL - q[1]![0]) / (T.L / 8);
    expect(n).toBeGreaterThan(2.5);
    expect(n).toBeLessThan(3.5);
  });
  it('corrected aims work in the real engine', () => {
    const balls = [cue(-0.7, 0.2), { id: 3, x: 0.5, y: 0.25 }];
    let found = 0;
    for (const kind of ['kick1', 'kick2', 'kick3', 'bank'] as const) {
      const s = shot({ ball: 2.6 });
      const q = runSystem(kind, balls, 3, s, T, P);
      if (!q || q.corrected === null) continue;
      found++;
      const r = simulate(balls, { ...s, aim: q.corrected }, T, P, { record: true });
      expect(r.events.some((e) => e.type === 'ball')).toBe(true);
    }
    expect(found).toBeGreaterThanOrEqual(3);
  });
});

describe('post-shot analysis', () => {
  const start = [cue(-0.3, -0.1), { id: 1, x: 0.5, y: 0.2 }];
  const target = { ball: 1, pocket: 5 };
  const g = pocketTarget(T.pockets[5]!);
  const base = shot({ ball: 2 });
  const good = solveAim(start, base, 1, g.x, g.y, T, P)!;
  const run = (o: object, next: number | null = null) => {
    const s = { ...base, aim: good.aim, ...o };
    return analyseShot(
      { start, shot: s, result: simulate(start, s, T, P, { record: true }), target, next, nextBall: null },
      T,
      P,
    );
  };
  it('reports a clean pot', () => {
    const a = run({});
    expect(a.potted).toBe(true);
    expect(Math.abs(a.errorDeg!)).toBeLessThan(0.01);
  });
  it('measures aim error and calls thick and thin correctly', () => {
    for (const d of [-1.5, 1.5]) {
      const a = run({ aim: good.aim + rad(d) });
      expect(a.potted).toBe(false);
      expect(a.errorDeg!).toBeCloseTo(d, 2);
      // The ideal cut sends the ball to one side; aiming further to that side's opposite is thinner.
      const thin = Math.sign(good.cut) === Math.sign(-d);
      expect(a.cause).toContain(thin ? 'thin' : 'thick');
      expect(a.fix).toContain(d > 0 ? 'right' : 'left');
    }
  });
  it('blames speed when the ball dies on the way', () => {
    const a = run({ speed: base.speed * 0.42, aim: good.aim });
    expect(a.potted).toBe(false);
    expect(a.cause + a.headline).toMatch(/speed|short/);
  });
  it('blames sidespin when the same aim works without it', () => {
    const a = run({ a: 0.4 });
    expect(a.potted).toBe(false);
    expect(a.cause).toContain('Sidespin');
  });
  it('blames throw when the ghost-ball line was aimed exactly', () => {
    // About a 34-degree cut from 1.4 m at gentle speed: a few degrees of throw is a clear miss.
    const s0 = [cue(-0.2, -0.35), { id: 1, x: 0, y: 0 }];
    const s = shot({ ball: 2, b: -0.15 });
    const aim = ghostAim(s0[0]!, s0[1]!, g.x, g.y, P.R).aim;
    const r = simulate(s0, { ...s, aim }, T, P, { record: true });
    expect(potted(r, 1, 5)).toBe(false);
    const a = analyseShot(
      { start: s0, shot: { ...s, aim }, result: r, target, next: null, nextBall: null },
      T,
      P,
    );
    expect(a.cause).toContain('threw');
    expect(a.fix).toContain('thinner');
  });
  it('separates position from the pot', () => {
    const s = { ...base, aim: good.aim };
    const a = analyseShot(
      {
        start: [...start, { id: 2, x: -1, y: 0.5 }],
        shot: s,
        result: simulate([...start, { id: 2, x: -1, y: 0.5 }], s, T, P, { record: true }),
        target,
        next: 0.1,
        nextBall: 2,
      },
      T,
      P,
    );
    expect(a.potted).toBe(true);
    expect(a.position).toBe('poor');
    expect(a.headline).toContain('Position missed');
  });
});

describe('position estimate', () => {
  it('ranks an easy shot above a hard one and tracks measured pot rates', () => {
    const easy = quickPot(cue(0.6, 0.1), { id: 1, x: 0.9, y: 0.35 }, 5, T, P, 'intermediate');
    const hard = quickPot(cue(-1, -0.4), { id: 1, x: 0.4, y: 0.45 }, 2, T, P, 'intermediate');
    expect(easy).toBeGreaterThan(0.9);
    expect(hard).toBeLessThan(easy);
    const q = positionQuality([cue(0.6, 0.1), { id: 1, x: 0.9, y: 0.35 }], [1], T, P, 'intermediate');
    expect(q).toMatchObject({ ball: 1, pocket: 5 });
  });
  it('stays close to pot rates measured on the engine', () => {
    const g = pocketTarget(T.pockets[5]!);
    const ob = { id: 1, x: 0.7, y: 0.1 };
    const line = Math.atan2(g.y - ob.y, g.x - ob.x);
    for (const skill of ['beginner', 'intermediate', 'pro'] as const)
      for (const cut of [0, 30])
        for (const d of [0.3, 1]) {
          const h = line - rad(cut);
          const c = cue(
            ob.x - Math.cos(line) * 2 * P.R - Math.cos(h) * d,
            ob.y - Math.sin(line) * 2 * P.R - Math.sin(h) * d,
          );
          const s = shot({ ball: 1.8 });
          const n = { ...s, aim: solveAim([c, ob], s, 1, g.x, g.y, T, P)!.aim };
          const rng = makeRng(5);
          let k = 0;
          for (let i = 0; i < 300; i++)
            if (potted(simulate([c, ob], withError(n, skill, rng), T, P), 1, 5)) k++;
          expect(Math.abs(k / 300 - quickPot(c, ob, 5, T, P, skill))).toBeLessThan(0.17);
        }
  });
  it('landing area grows with weaker skill', () => {
    const balls = [cue(-0.6, 0)];
    const a = landingArea(balls, shot({ ball: 1 }), 'pro', T, P, makeRng(3))!;
    const b = landingArea(balls, shot({ ball: 1 }), 'beginner', T, P, makeRng(3))!;
    expect(b.rx).toBeGreaterThan(a.rx * 2);
  });
});
