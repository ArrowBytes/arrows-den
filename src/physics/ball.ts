import type { PhysicsParams } from './constants';

export const enum S {
  Stationary = 0,
  Spinning = 1,
  Sliding = 2,
  Rolling = 3,
  Airborne = 4,
  /** Past the drop edge, over the hole, but not yet captured. */
  Falling = 5,
  Pocketed = 6,
  Off = 7,
}
export const STATE_NAMES = [
  'stationary',
  'spinning',
  'sliding',
  'rolling',
  'airborne',
  'falling',
  'pocketed',
  'off-table',
] as const;

/** Phase-space state plus the constant accelerations of the current closed-form segment. */
export interface Ball {
  id: number;
  s: S;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  /** Seconds until this segment's own transition, measured from the segment start. */
  tEnd: number;
  /** Height of the surface supporting or below the ball: 0 bed, nose height on the rail top. */
  floor: number;
  pocket: number;
  /** Rolling off the rail top: ignore the nose until the ball lands. */
  skipRail: boolean;
}

export const inPlay = (b: Ball): boolean => b.s <= S.Falling;
export const moving = (b: Ball): boolean => b.s >= S.Sliding && b.s <= S.Falling;

export function newBall(id: number, x: number, y: number, R: number): Ball {
  return {
    id,
    s: S.Stationary,
    x,
    y,
    z: R,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    ax: 0,
    ay: 0,
    az: 0,
    bx: 0,
    by: 0,
    tEnd: Infinity,
    floor: 0,
    pocket: -1,
    skipRail: false,
  };
}

/** Advance a ball along its current closed-form segment. */
export function advance(b: Ball, dt: number, p: PhysicsParams): void {
  if (dt <= 0) return;
  switch (b.s) {
    case S.Stationary:
    case S.Pocketed:
    case S.Off:
      return;
    case S.Airborne:
    case S.Falling:
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt + 0.5 * b.az * dt * dt;
      b.vz += b.az * dt;
      return;
    default:
      b.x += b.vx * dt + 0.5 * b.ax * dt * dt;
      b.y += b.vy * dt + 0.5 * b.ay * dt * dt;
      b.vx += b.ax * dt;
      b.vy += b.ay * dt;
      b.wx += b.bx * dt;
      b.wy += b.by * dt;
      if (b.wz !== 0) {
        const d = p.spinDecel * dt;
        b.wz = b.wz > 0 ? Math.max(0, b.wz - d) : Math.min(0, b.wz + d);
      }
  }
  if (b.tEnd !== Infinity) b.tEnd -= dt;
}

const SLIP_EPS = 1e-6;
const V_EPS = 1e-6;
const W_EPS = 1e-5;

/** Choose the motion state from the velocities and set the segment's accelerations and duration. */
export function classify(b: Ball, p: PhysicsParams): void {
  b.ax = b.ay = b.az = b.bx = b.by = 0;
  if (b.s === S.Airborne || b.s === S.Falling) {
    b.az = -p.g;
    b.tEnd = Infinity;
    return;
  }
  if (b.s >= S.Pocketed) return;
  b.vz = 0;
  const R = p.R;
  // u = v + R (k x w), with k x w = (-wy, wx, 0)
  const ux = b.vx - R * b.wy;
  const uy = b.vy + R * b.wx;
  const u = Math.hypot(ux, uy);
  const v = Math.hypot(b.vx, b.vy);
  if (u > SLIP_EPS) {
    const f = (p.muSlide * p.g) / u;
    b.s = S.Sliding;
    b.ax = -f * ux;
    b.ay = -f * uy;
    // dw/dt = (5 mu g / 2R) (k x u_hat)
    const h = (5 * f) / (2 * R);
    b.bx = -h * uy;
    b.by = h * ux;
    b.tEnd = (2 * u) / (7 * p.muSlide * p.g);
    if (v > V_EPS || b.tEnd > 1e-7) return;
  }
  if (v > V_EPS) {
    const f = (p.muRoll * p.g) / v;
    b.s = S.Rolling;
    b.wx = -b.vy / R;
    b.wy = b.vx / R;
    b.ax = -f * b.vx;
    b.ay = -f * b.vy;
    b.bx = -b.ay / R;
    b.by = b.ax / R;
    b.tEnd = v / (p.muRoll * p.g);
    return;
  }
  b.vx = b.vy = b.wx = b.wy = 0;
  if (Math.abs(b.wz) > W_EPS) {
    b.s = S.Spinning;
    b.tEnd = Math.abs(b.wz) / p.spinDecel;
    return;
  }
  b.wz = 0;
  b.s = S.Stationary;
  b.tEnd = Infinity;
}

export function energy(b: Ball, p: PhysicsParams): number {
  if (!inPlay(b)) return 0;
  const I = 0.4 * p.m * p.R * p.R;
  return (
    0.5 * p.m * (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) +
    0.5 * I * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) +
    p.m * p.g * (b.z - p.R)
  );
}
