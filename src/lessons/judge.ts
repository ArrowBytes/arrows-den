import {
  cueSpeedFor,
  minElevation,
  simulate,
  type BallPos,
  type PhysicsParams,
  type ShaftKind,
  type Shot,
  type SimResult,
  type Table,
} from '../physics';
import { S } from '../physics/ball';
import { pocketTarget, potted, solveAim, toRad } from '../coach/aim';
import { positionQuality } from '../coach/position';
import { extractFacts, groupOf } from '../rules';
import type { Area, Goal, Setup } from './types';

export const unit = (t: Table): number => t.L / 8;

/** Layout in metres, nudged apart where rounding made balls overlap. */
export function toBalls(setup: Pick<Setup, 'balls'>, t: Table, p: PhysicsParams): BallPos[] {
  const u = unit(t);
  const lx = t.halfL - t.reach - 1e-6;
  const ly = t.halfW - t.reach - 1e-6;
  const out: BallPos[] = [];
  for (const [id, x, y] of setup.balls) {
    const b = { id, x: Math.max(-lx, Math.min(lx, x * u)), y: Math.max(-ly, Math.min(ly, y * u)) };
    for (const o of out) {
      const d = Math.hypot(b.x - o.x, b.y - o.y);
      if (d < 2 * p.R + 1e-7) {
        const k = (2 * p.R + 2e-7) / (d || 1);
        b.x = o.x + (b.x - o.x) * k;
        b.y = o.y + (b.y - o.y) * k;
      }
    }
    out.push(b);
  }
  return out;
}

export interface Verdict {
  pass: boolean;
  /** 0 to 10. */
  points: number;
  note: string;
  /** A run-out continues while this is true. */
  goesOn: boolean;
}

export const areaDistance = (a: Area, x: number, y: number): number =>
  a.r !== undefined
    ? Math.hypot(x - a.x, y - a.y) / a.r
    : Math.max(Math.abs(x - a.x) / (a.w ?? 1), Math.abs(y - a.y) / (a.h ?? 1));

const fail = (note: string, points = 0): Verdict => ({ pass: false, points, note, goesOn: false });

export function judge(
  goal: Goal,
  start: readonly BallPos[],
  shot: Shot,
  r: SimResult,
  t: Table,
  p: PhysicsParams,
): Verdict {
  const f = extractFacts(start, r, t, p, shot.b < -0.45);
  const u = unit(t);
  if (r.strike?.miscue)
    return fail(
      f.scoop
        ? 'That was a scoop: the tip dug under the ball. Hit nearer the centre, from above.'
        : 'Miscue. Keep the tip inside the dashed circle.',
    );
  if (f.scratch) return fail('The cue ball went into a pocket.');
  if (f.cueOff || f.off.length) return fail('A ball left the table. Use less speed.');
  const left = r.balls.filter((b) => b.s === 0);
  if (goal.run) {
    const ids = start.map((b) => b.id).filter((b) => b > 0);
    const group = ids.filter((b) => b !== 8);
    const legal =
      goal.run === 'rotation' ? [Math.min(...ids)] : goal.run === 'eight' && group.length ? group : ids;
    if (f.firstHit === null || !legal.includes(f.firstHit))
      return fail(
        f.firstHit === null
          ? 'You missed every ball.'
          : `You hit the ${f.firstHit} first. It had to be the ${legal.join(' or ')}.`,
      );
    if (!f.pocketed.length) return fail(`Nothing dropped. ${ids.length} left.`);
    if (goal.run === 'eight' && group.length && f.pocketed.some((q) => q.ball === 8))
      return fail('The 8 went in too early.');
    if (goal.run === 'rotation' && f.pocketed.some((q) => q.ball === 9))
      return { pass: true, points: 10, note: 'The 9 is down. That wins.', goesOn: false };
    if (left.length <= 1) return { pass: true, points: 10, note: 'Table cleared.', goesOn: false };
    return { pass: false, points: 0, note: `${left.length - 1} to go.`, goesOn: true };
  }
  if (goal.hit !== undefined && f.firstHit !== goal.hit)
    return fail(
      f.firstHit === null
        ? `The cue ball did not reach the ${goal.hit}.`
        : `The cue ball hit the ${f.firstHit} first, not the ${goal.hit}.`,
    );
  const touched = goal.avoid?.find((id) =>
    r.events.some((e) => e.type === 'ball' && ((e.a === 0 && e.b === id) || (e.b === 0 && e.a === id))),
  );
  if (touched !== undefined) return fail(`The cue ball touched the ${touched}.`);
  const first = r.events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0));
  if (goal.jump && !goal.rails && first) {
    const railed = r.events.some((e) => e.type === 'cushion' && e.ball === 0 && e.t < first.t);
    if (railed) return fail('It got there off a rail. Go over the blocker instead.');
  }
  if (goal.rails) {
    const n = r.events.filter(
      (e) => e.type === 'cushion' && e.ball === 0 && e.t < (first?.t ?? Infinity),
    ).length;
    if (n < goal.rails[0])
      return fail(
        goal.rails[0] === 1
          ? 'It has to touch a rail before the ball.'
          : `It needs ${goal.rails[0]} rails before the ball; you used ${n}.`,
      );
    if (n > goal.rails[1])
      return fail(goal.rails[1] === 0 ? 'It touched a rail on the way.' : `It took ${n} rails to get there.`);
  }
  if (
    goal.jump &&
    !(r.paths.get(0) ?? []).some((s) => s.s === S.Airborne && s.t0 < (first?.t ?? 0) && s.vz > 0.4)
  )
    return fail('The cue ball stayed too low to count as a jump.');
  if (goal.pot && !potted(r, goal.pot.ball, goal.pot.pocket ?? null))
    return fail(`The ${goal.pot.ball} did not go in.`);
  if (goal.made !== undefined && f.pocketed.length < goal.made) return fail('No ball dropped.');
  if (goal.spread !== undefined && f.objectRails < goal.spread)
    return fail(
      `${f.objectRails} ${f.objectRails === 1 ? 'ball' : 'balls'} reached a rail; the target is ${goal.spread}.`,
      Math.min(9, f.objectRails),
    );
  if (goal.legal && !f.railAfterContact)
    return fail('Nothing reached a rail after contact, so that is a foul.');
  const c = left.find((b) => b.id === 0)!;
  const made = goal.pot ? 'Pot made, but the' : 'The';
  if (goal.stop !== undefined && first) {
    const [gx, gy] =
      first.type === 'ball' ? (first.a === 0 ? [first.ax, first.ay] : [first.bx, first.by]) : [c.x, c.y];
    const d = Math.hypot(c.x - gx, c.y - gy) / u;
    if (d > goal.stop) {
      const obj =
        first.type === 'ball' ? (first.a === 0 ? [first.bx, first.by] : [first.ax, first.ay]) : [gx, gy];
      const ahead = (c.x - gx) * (obj[0]! - gx) + (c.y - gy) * (obj[1]! - gy) > 0;
      return fail(
        `${made} cue ball ${ahead ? 'rolled on' : 'came back'} ${Math.round(d * u * 100)} cm. ${ahead ? 'Hit lower or firmer.' : 'Hit nearer the centre.'}`,
      );
    }
  }
  if (goal.cueIn) {
    const d = areaDistance(goal.cueIn, c.x / u, c.y / u);
    const points = goal.near ? Math.max(0, Math.round(10 * (1 - d))) : d <= 1 ? 10 : 0;
    if (d > 1) {
      // Did it pass through on the way? Then speed was too high; otherwise it never got there.
      const through = (r.paths.get(0) ?? []).some(
        (s) => s.t0 > (first?.t ?? 0.2) && areaDistance(goal.cueIn!, s.x / u, s.y / u) <= 1.15,
      );
      const gap = Math.round(
        Math.max(1, Math.hypot(c.x / u - goal.cueIn.x, c.y / u - goal.cueIn.y) * u * 100),
      );
      return fail(
        `${made} cue ball stopped ${gap} cm from the middle of the target. ${through ? 'It ran past: use less speed.' : 'It never got there: change the speed or tip height.'}`,
        points,
      );
    }
    if (goal.near) return { pass: points >= 5, points, note: `${points} points.`, goesOn: false };
  }
  if (goal.leave !== undefined) {
    const q = positionQuality(left, [goal.hit ?? 1], t, p, 'intermediate').score;
    if (q > goal.leave)
      return fail(
        `Legal, but it leaves a ${q > 0.75 ? 'clear' : 'possible'} shot on the ${goal.hit}. Hide it or leave more distance.`,
      );
  }
  return {
    pass: true,
    points: 10,
    note: goal.leave !== undefined ? 'Well hidden.' : goal.cueIn ? 'Right where you wanted it.' : 'Good.',
    goesOn: false,
  };
}

export interface Solved {
  aim: number;
  a: number;
  b: number;
  elevation: number;
  speed: number;
  cue: NonNullable<Setup['ideal']['cue']>;
}

/** Find an aim that meets the goal with the setup's own speed and spin, adjusting those slightly if cloth or rails differ. */
export function solveSetup(setup: Setup, t: Table, p: PhysicsParams, shaft: ShaftKind): Solved | null {
  const balls = toBalls(setup, t, p);
  const cue = balls.find((b) => b.id === 0)!;
  const others = balls.filter((b) => b.id !== 0);
  const { ideal, goal } = setup;
  const kind = ideal.cue ?? 'playing';
  const firstShot: Goal = goal.run
    ? {
        say: '',
        pot: {
          ball:
            goal.run === 'eight'
              ? (others.find((b) => groupOf(b.id))?.id ?? 8)
              : Math.min(...others.map((b) => b.id)),
        },
      }
    : goal;
  const attempt = (aim: number, speed: number, b: number): { ok: boolean; input: Solved } => {
    const input: Solved = {
      aim,
      a: ideal.a ?? 0,
      b,
      elevation: toRad(ideal.elevation ?? 0),
      speed,
      cue: kind,
    };
    input.elevation = Math.max(input.elevation, minElevation(cue.x, cue.y, input, t, p, others).min);
    const s: Shot = { ...input, speed: cueSpeedFor(speed, kind, p), shaft };
    return { ok: judge(firstShot, balls, s, simulate(balls, s, t, p, { record: true }), t, p).pass, input };
  };
  for (const db of [0, -0.08, 0.08])
    for (const k of [1, 0.92, 1.08, 0.85, 1.16, 1.3, 0.75]) {
      const speed = ideal.speed * k;
      const b = (ideal.b ?? 0) + db;
      if (firstShot.pot && (firstShot.hit === undefined || firstShot.hit === firstShot.pot.ball)) {
        const pockets = firstShot.pot.pocket !== undefined ? [t.pockets[firstShot.pot.pocket]!] : t.pockets;
        for (const q of pockets) {
          const g = pocketTarget(q);
          const base = attempt(0, speed, b).input;
          const s = solveAim(
            balls,
            { ...base, elevation: Math.max(base.elevation, 0.03), speed: cueSpeedFor(speed, kind, p), shaft },
            firstShot.pot.ball,
            g.x,
            g.y,
            t,
            p,
          );
          if (!s) continue;
          const r = attempt(s.aim, speed, b);
          if (r.ok) return r.input;
        }
      }
      // Scan for the widest run of aims that works and take its middle.
      const to = others[0] ? Math.atan2(others[0].y - cue.y, others[0].x - cue.x) : 0;
      const mid =
        setup.near !== undefined
          ? toRad(setup.near)
          : firstShot.hit !== undefined
            ? aimTo(cue, others, firstShot.hit)
            : to;
      const wide = toRad(setup.near !== undefined ? 24 : firstShot.rails ? 180 : 40);
      const step = toRad(0.2);
      let best = { n: 0, at: 0 };
      let run = 0;
      const close = (end: number): void => {
        // Prefer wide windows, but not one far from the intended line.
        const at = mid + end - ((run - 1) * step) / 2;
        const n = run / (1 + Math.abs(at - mid) / toRad(setup.near !== undefined ? 3 : 60));
        if (run && n > best.n) best = { n, at };
        run = 0;
      };
      for (let d = -wide; d <= wide; d += step) {
        if (attempt(mid + d, speed, b).ok) run++;
        else close(d - step);
      }
      close(wide);
      if (best.n && attempt(best.at, speed, b).ok) return attempt(best.at, speed, b).input;
    }
  return null;
}
const aimTo = (c: BallPos, list: readonly BallPos[], id: number): number => {
  const o = list.find((b) => b.id === id)!;
  return Math.atan2(o.y - c.y, o.x - c.x);
};
