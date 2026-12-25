import type { Ball } from './ball';
import { S } from './ball';
import { bounceOnSurface } from './collide';
import {
  CUES,
  END_MASS_RATIO,
  MISCUE_CERTAIN,
  MISCUE_START,
  type CueKind,
  type PhysicsParams,
  type ShaftKind,
} from './constants';
import type { Table } from './table';

/**
 * Tip offsets are measured in the cue's own frame (as seen looking down the cue), in ball radii.
 * a > 0 is right english, b > 0 is above centre. See docs/PHYSICS.md for the relation to table-frame offsets.
 */
export interface Shot {
  /** Aim direction, radians, measured from +x toward +y. */
  aim: number;
  /** Cue elevation, radians. */
  elevation: number;
  /** Cue stick speed at impact, m/s. */
  speed: number;
  a: number;
  b: number;
  cue: CueKind;
  shaft: ShaftKind;
  /** 0-1 draw deciding whether a risky offset miscues. Omit for "never miscues" (previews). */
  miscueRoll?: number;
}

export interface StrikeResult {
  v: [number, number, number];
  w: [number, number, number];
  /** Angle between the aim line and the launch direction; positive = left. */
  squirt: number;
  miscue: boolean;
}

export function miscueRisk(a: number, b: number): number {
  const r = Math.hypot(a, b);
  if (r <= MISCUE_START) return 0;
  return Math.min(1, (r - MISCUE_START) / (MISCUE_CERTAIN - MISCUE_START));
}

/** Impulse per unit ball mass along the cue: V(1 + e) / (1 + m/M + (5/2)(a^2 + b^2)), offsets in radii. */
function cueImpulse(V: number, offset2: number, cue: CueKind, p: PhysicsParams): number {
  const c = CUES[cue];
  return ((1 + c.eTip) * V) / (1 + p.m / c.mass + 2.5 * offset2);
}

/** Cue-stick speed that sends a centre-ball hit off at `ballSpeed`. */
export const cueSpeedFor = (ballSpeed: number, cue: CueKind, p: PhysicsParams): number =>
  ballSpeed / cueImpulse(1, 0, cue, p);
export const ballSpeedFor = (cueSpeed: number, cue: CueKind, p: PhysicsParams): number =>
  cueSpeed * cueImpulse(1, 0, cue, p);

/** Launch velocity and spin the instant the tip leaves, before the cloth reacts. */
export function strike(shot: Shot, p: PhysicsParams): StrikeResult {
  let { a, b } = shot;
  const cp = Math.cos(shot.aim);
  const sp = Math.sin(shot.aim);
  const cT = Math.cos(shot.elevation);
  const sT = Math.sin(shot.elevation);
  const miscue = shot.miscueRoll !== undefined && shot.miscueRoll < miscueRisk(a, b);
  const r0 = Math.hypot(a, b);
  if (r0 > 0.95) {
    a *= 0.95 / r0;
    b *= 0.95 / r0;
  }
  const c2 = 1 - a * a - b * b;
  const c = Math.sqrt(c2);
  // Cue frame: d forward, e1 right, e2 up-perpendicular.
  const d = [cT * cp, cT * sp, -sT] as const;
  const e1 = [sp, -cp, 0] as const;
  const e2 = [sT * cp, sT * sp, cT] as const;
  let jd = cueImpulse(shot.speed, a * a + b * b, shot.cue, p);
  // Squirt (TP A.31): the tip carries effective end mass me sideways without slipping.
  let j1 = (-jd * 2.5 * a * Math.sqrt(1 - a * a)) / (1 + END_MASS_RATIO[shot.shaft] + 2.5 * (1 - a * a));
  let j2 = 0;
  if (miscue) {
    // The tip skids off: little forward impulse, and a shove away from the offset.
    const r = Math.hypot(a, b);
    jd *= 0.42;
    j1 = (-jd * 0.35 * a) / r;
    j2 = (-jd * 0.35 * b) / r;
  }
  const J = [0, 1, 2].map((i) => jd * d[i]! + j1 * e1[i]! + j2 * e2[i]!) as [number, number, number];
  const r = [0, 1, 2].map((i) => a * e1[i]! + b * e2[i]! - c * d[i]!) as [number, number, number];
  const k = 2.5 / p.R;
  const w: [number, number, number] = [
    k * (r[1] * J[2] - r[2] * J[1]),
    k * (r[2] * J[0] - r[0] * J[2]),
    k * (r[0] * J[1] - r[1] * J[0]),
  ];
  return { v: J, w, squirt: Math.atan2(cp * J[1] - sp * J[0], cp * J[0] + sp * J[1]), miscue };
}

/** Apply a strike to a resting ball, including the rebound off the slate for a downward hit. */
export function applyStrike(ball: Ball, shot: Shot, p: PhysicsParams): StrikeResult {
  const r = strike(shot, p);
  [ball.vx, ball.vy, ball.vz] = r.v;
  [ball.wx, ball.wy, ball.wz] = r.w;
  if (ball.vz < 0) bounceOnSurface(ball, p);
  if (ball.vz >= p.hopMin) ball.s = S.Airborne;
  else {
    ball.vz = 0;
    ball.s = S.Sliding;
  }
  return r;
}

export interface Elevation {
  min: number;
  /** What forces the cue up: a rail, a ball id, or nothing beyond the natural minimum. */
  blocker: 'none' | 'rail' | number;
}

const NATURAL_MIN = 0.6 * (Math.PI / 180);
export const MAX_ELEVATION = (85 * Math.PI) / 180;

/** Clearance (m) between the cue and one obstacle at elevation T; negative means they intersect. */
function clearances(
  T: number,
  x: number,
  y: number,
  shot: Pick<Shot, 'aim' | 'a' | 'b' | 'cue'>,
  t: Table,
  p: PhysicsParams,
  others: readonly { id: number; x: number; y: number }[],
): { gap: number; by: 'rail' | number } {
  const cue = CUES[shot.cue];
  const cp = Math.cos(shot.aim);
  const sp = Math.sin(shot.aim);
  const cT = Math.cos(T);
  const sT = Math.sin(T);
  const c = Math.sqrt(Math.max(0, 1 - shot.a * shot.a - shot.b * shot.b));
  // Cue axis start (tip centre) and backward direction.
  const ox = x + p.R * (shot.a * sp + shot.b * sT * cp - c * cT * cp);
  const oy = y + p.R * (-shot.a * cp + shot.b * sT * sp - c * cT * sp);
  const oz = p.R + p.R * (shot.b * cT + c * sT);
  const bx = -cT * cp;
  const by = -cT * sp;
  const slope = (cue.buttRadius - cue.tipRadius) / cue.length;
  let gap = Infinity;
  let blocker: 'rail' | number = 'rail';
  // Where the cue passes over the nose line and the outer rail edge.
  const cross = (hl: number, hw: number): number => {
    const sx = bx !== 0 ? ((bx > 0 ? hl : -hl) - ox) / bx : Infinity;
    const sy = by !== 0 ? ((by > 0 ? hw : -hw) - oy) / by : Infinity;
    return Math.max(0, Math.min(sx < 0 ? 0 : sx, sy < 0 ? 0 : sy));
  };
  const s0 = cross(t.halfL, t.halfW);
  const s1 = Math.min(cue.length, cross(t.halfL + t.railWidth, t.halfW + t.railWidth));
  if (s0 < cue.length) {
    for (const s of [s0, s1]) {
      // The rail top is a plane for the cue; the pocket gaps are ignored (the cue still needs a bridge there).
      const g = oz + s * sT - (cue.tipRadius + slope * s) * cT - t.noseH;
      if (g < gap) gap = g;
    }
  }
  for (const o of others) {
    const dx = o.x - ox;
    const dy = o.y - oy;
    const dz = p.R - oz;
    const s = Math.min(cue.length, Math.max(0, dx * bx + dy * by + dz * sT));
    const g = Math.hypot(dx - s * bx, dy - s * by, dz - s * sT) - p.R - (cue.tipRadius + slope * s);
    if (g < gap) {
      gap = g;
      blocker = o.id;
    }
  }
  return { gap, by: blocker };
}

/** Lowest elevation at which the cue clears every rail and ball behind the cue ball. */
export function minElevation(
  x: number,
  y: number,
  shot: Pick<Shot, 'aim' | 'a' | 'b' | 'cue'>,
  t: Table,
  p: PhysicsParams,
  others: readonly { id: number; x: number; y: number }[],
): Elevation {
  const near = others.filter((o) => {
    // Only balls behind the contact point can obstruct.
    const dx = o.x - x;
    const dy = o.y - y;
    return (
      -(dx * Math.cos(shot.aim) + dy * Math.sin(shot.aim)) > -p.R &&
      Math.abs(dx * Math.sin(shot.aim) - dy * Math.cos(shot.aim)) < 0.06
    );
  });
  const test = (T: number): { gap: number; by: 'rail' | number } => clearances(T, x, y, shot, t, p, near);
  const first = test(NATURAL_MIN);
  if (first.gap >= 0) return { min: NATURAL_MIN, blocker: 'none' };
  let by = first.by;
  const step = Math.PI / 720;
  let T = NATURAL_MIN;
  while (T < MAX_ELEVATION) {
    const n = test(T + step);
    if (n.gap >= 0) break;
    by = n.by;
    T += step;
  }
  let lo = T;
  let hi = Math.min(T + step, MAX_ELEVATION);
  for (let i = 0; i < 24; i++) {
    const mid = 0.5 * (lo + hi);
    if (test(mid).gap >= 0) hi = mid;
    else lo = mid;
  }
  return { min: hi, blocker: by };
}

/** Speed the cue keeps after the hit, along its line. Used for the double-hit check. */
export const cueFollowSpeed = (shot: Shot, p: PhysicsParams): number =>
  shot.speed -
  (cueImpulse(shot.speed, shot.a * shot.a + shot.b * shot.b, shot.cue, p) * p.m) / CUES[shot.cue].mass;
