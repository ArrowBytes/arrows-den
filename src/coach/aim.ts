import { S } from '../physics/ball';
import {
  simulate,
  strike,
  type BallPos,
  type PhysicsParams,
  type Pocket,
  type Shot,
  type SimResult,
  type Table,
} from '../physics';

export const wrap = (a: number): number => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
};
export const toDeg = (r: number): number => (r * 180) / Math.PI;
export const toRad = (d: number): number => (d * Math.PI) / 180;

/**
 * Where a ball should be sent for a pocket. Corner pockets are played to the middle of the mouth; for balls
 * coming along a rail the mouth centre still leaves equal room at both points.
 */
export const pocketTarget = (q: Pocket): { x: number; y: number } => {
  const s = q.kind === 'corner' ? 0.012 : 0.004;
  return { x: q.mx + q.ax * s, y: q.my + q.ay * s };
};

/** Distance from point c to segment a-b. */
export function segmentDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx - cx, ay + t * dy - cy);
}

export function pathClear(
  balls: readonly BallPos[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  R: number,
  ignore: readonly number[],
): boolean {
  return balls.every(
    (b) => ignore.includes(b.id) || segmentDistance(ax, ay, bx, by, b.x, b.y) > 2 * R + 5e-4,
  );
}

export interface FirstContact {
  ball: number;
  t: number;
  /** Cue-ball centre at contact (the ghost ball). */
  gx: number;
  gy: number;
  gz: number;
  ox: number;
  oy: number;
  /** Cue-ball travel direction just before contact. */
  dir: number;
  speed: number;
  /** Signed angle from travel direction to the line of centres. Positive: object ball goes left. */
  cut: number;
  /** Share of the object ball covered as seen from the cue ball: 1 full, 0.5 half, 0 miss. */
  fraction: number;
  /** Object-ball direction just after contact and its deviation from the line of centres. */
  objectDir: number;
  objectSpeed: number;
  throwAngle: number;
  /** Cue-ball direction just after contact. */
  cueDir: number;
  /** 1 = natural roll, 0 = stun, negative = draw at contact. */
  rollRatio: number;
  airborne: boolean;
}

export function firstContact(r: SimResult, p: PhysicsParams): FirstContact | null {
  const e = r.events.find((q) => q.type === 'ball' && (q.a === 0 || q.b === 0));
  if (!e || e.type !== 'ball') return null;
  const cueIsA = e.a === 0;
  const ball = cueIsA ? e.b : e.a;
  const segs = r.paths.get(0);
  if (!segs) return null;
  let before = segs[0]!;
  let after = segs[0]!;
  for (const s of segs) {
    if (s.t0 < e.t) before = s;
    else {
      after = s;
      break;
    }
  }
  const dt = e.t - before.t0;
  const vx = before.vx + before.ax * dt;
  const vy = before.vy + before.ay * dt;
  const wx = before.wx + before.bx * dt;
  const wy = before.wy + before.by * dt;
  const [gx, gy, gz, ox, oy] = cueIsA ? [e.ax, e.ay, e.az, e.bx, e.by] : [e.bx, e.by, e.bz, e.ax, e.ay];
  const dir = Math.atan2(vy, vx);
  const line = Math.atan2(oy - gy, ox - gx);
  const cut = wrap(line - dir);
  const speed = Math.hypot(vx, vy);
  const obj = r.paths.get(ball)?.find((s) => s.t0 >= e.t && Math.hypot(s.vx, s.vy) > 1e-9);
  const objectDir = obj ? Math.atan2(obj.vy, obj.vx) : line;
  return {
    ball,
    t: e.t,
    gx,
    gy,
    gz,
    ox,
    oy,
    dir,
    speed,
    cut,
    fraction: Math.max(0, 1 - Math.abs(Math.sin(cut))),
    objectDir,
    objectSpeed: obj ? Math.hypot(obj.vx, obj.vy) : 0,
    throwAngle: wrap(objectDir - line),
    cueDir: Math.atan2(after.vy, after.vx),
    rollRatio: speed > 0 ? (p.R * (wy * Math.cos(dir) - wx * Math.sin(dir))) / speed : 0,
    airborne: before.s === S.Airborne,
  };
}

export const fractionName = (f: number): string => {
  if (f > 0.93) return 'full';
  if (f > 0.625) return '3/4 ball';
  if (f > 0.375) return 'half ball';
  if (f > 0.17) return '1/4 ball';
  return 'thin';
};

/** Ghost-ball aim ignoring throw, squirt and swerve. */
export function ghostAim(
  cue: BallPos,
  ob: BallPos,
  tx: number,
  ty: number,
  R: number,
): { aim: number; cut: number; gx: number; gy: number } {
  const d = Math.hypot(tx - ob.x, ty - ob.y);
  const gx = ob.x - ((tx - ob.x) / d) * 2 * R;
  const gy = ob.y - ((ty - ob.y) / d) * 2 * R;
  const aim = Math.atan2(gy - cue.y, gx - cue.x);
  return { aim, gx, gy, cut: wrap(Math.atan2(ty - ob.y, tx - ob.x) - aim) };
}

export interface Solution {
  aim: number;
  /** Aim correction relative to the plain ghost-ball line. */
  correction: number;
  cut: number;
}

/**
 * Find the cue direction that sends `ballId` along the line to (tx, ty), compensating for throw, squirt and
 * swerve by running the real engine. Returns null when the ball cannot be reached first.
 */
export function solveAim(
  balls: readonly BallPos[],
  shot: Shot,
  ballId: number,
  tx: number,
  ty: number,
  table: Table,
  p: PhysicsParams,
): Solution | null {
  const cue = balls.find((b) => b.id === 0);
  const ob = balls.find((b) => b.id === ballId);
  if (!cue || !ob) return null;
  const g = ghostAim(cue, ob, tx, ty, p.R);
  if (Math.abs(g.cut) > toRad(86)) return null;
  const want = Math.atan2(ty - ob.y, tx - ob.x);
  const pair = [cue, ob];
  const near = Math.hypot(ob.x - cue.x, ob.y - cue.y) < 2 * p.R + 1e-6;
  const miss = (aim: number): number | null => {
    let seen = false;
    const r = simulate(pair, { ...shot, aim, miscueRoll: undefined }, table, p, {
      until: (e) => {
        if (e.type === 'ball') seen = true;
        return e.type === 'ball' || e.type === 'cushion';
      },
    });
    if (!seen) return null;
    const b = r.balls[1]!;
    return wrap(Math.atan2(b.vy, b.vx) - want);
  };
  const lim = Math.asin(Math.min(1, (2 * p.R) / Math.max(2 * p.R, Math.hypot(ob.x - cue.x, ob.y - cue.y))));
  const centre = Math.atan2(ob.y - cue.y, ob.x - cue.x);
  let a0 = g.aim - strike({ ...shot, aim: g.aim, miscueRoll: undefined }, p).squirt;
  let f0 = miss(a0);
  for (let k = 0; f0 === null && k < 6; k++) {
    a0 = centre + (a0 - centre) * 0.97;
    f0 = miss(a0);
  }
  if (f0 === null) return null;
  // Turning the aim left sends the object ball right by roughly the distance ratio.
  let a1 = a0 + Math.max(-0.02, Math.min(0.02, f0 * lim * Math.cos(g.cut)));
  if (near) a1 = a0 + f0;
  let f1 = miss(a1);
  for (let k = 0; k < 14; k++) {
    if (f1 === null) {
      a1 = 0.5 * (a0 + a1);
      f1 = miss(a1);
      continue;
    }
    if (Math.abs(f1) < 1e-6) break;
    const den = f1 - f0;
    if (Math.abs(den) < 1e-14) break;
    let step = (-f1 * (a1 - a0)) / den;
    step = Math.max(-0.05, Math.min(0.05, step));
    a0 = a1;
    f0 = f1;
    a1 += step;
    f1 = miss(a1);
  }
  if (f1 === null || Math.abs(f1) > 2e-3) return null;
  return { aim: wrap(a1), correction: wrap(a1 - g.aim), cut: g.cut };
}

/** Did `ball` go into `pocket` (or any pocket when null)? */
export const potted = (r: SimResult, ball: number, pocket: number | null = null): boolean =>
  r.events.some((e) => e.type === 'pocket' && e.ball === ball && (pocket === null || e.pocket === pocket));

/**
 * Half-angles (radians) by which the aim may drift to either side before the pot is missed, found by
 * bisection on the real engine. `null` when the shot does not go in as aimed.
 */
export function marginOfError(
  balls: readonly BallPos[],
  shot: Shot,
  ball: number,
  pocket: number,
  table: Table,
  p: PhysicsParams,
): { left: number; right: number } | null {
  const ok = (d: number): boolean =>
    potted(
      simulate(balls, { ...shot, aim: shot.aim + d, miscueRoll: undefined }, table, p, {
        until: (e) =>
          (e.type === 'pocket' && e.ball === ball) ||
          (e.type === 'cushion' && e.ball === ball && e.part === 'nose' && e.t > 6),
      }),
      ball,
      pocket,
    );
  if (!ok(0)) return null;
  const side = (dir: 1 | -1): number => {
    let lo = 0;
    let hi = 2e-4;
    while (hi < 0.12 && ok(dir * hi)) {
      lo = hi;
      hi *= 2;
    }
    for (let i = 0; i < 7; i++) {
      const mid = 0.5 * (lo + hi);
      if (ok(dir * mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  return { left: side(1), right: side(-1) };
}
