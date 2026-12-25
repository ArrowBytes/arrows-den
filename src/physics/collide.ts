import { S, type Ball } from './ball';
import type { PhysicsParams } from './constants';

/** Slowest separation after any contact. Keeps pushing contacts from repeating infinitely fast. */
export const V_SEP = 1e-3;

/**
 * Impact with the slate or rail top. Restitution along z plus Coulomb friction, which cannot reverse slip.
 * Returns the rebound speed (0 when the cloth absorbs it).
 */
export function bounceOnSurface(b: Ball, p: PhysicsParams): number {
  const vn = -b.vz;
  if (vn <= 0) return b.vz;
  const out = p.eSlate * vn;
  const rebound = out < p.hopMin ? 0 : out;
  const ux = b.vx - p.R * b.wy;
  const uy = b.vy + p.R * b.wx;
  const u = Math.hypot(ux, uy);
  if (u > 0) {
    const j = Math.min(p.muSlide * (vn + rebound), (2 / 7) * u) / u;
    b.vx -= j * ux;
    b.vy -= j * uy;
    // r = -R k, impulse J = -j u: dw = (5 / 2R) (k x J_dir) scaled
    const h = (5 * j) / (2 * p.R);
    b.wx -= h * uy;
    b.wy += h * ux;
  }
  b.vz = rebound;
  return rebound;
}

/** Ball-ball impact in 3D. `n` runs from a to b. Returns the closing speed. */
export function collideBalls(a: Ball, b: Ball, p: PhysicsParams): number {
  let nx = b.x - a.x;
  let ny = b.y - a.y;
  let nz = b.z - a.z;
  const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
  nx /= d;
  ny /= d;
  nz /= d;
  const rx = a.vx - b.vx;
  const ry = a.vy - b.vy;
  const rz = a.vz - b.vz;
  const vn = rx * nx + ry * ny + rz * nz;
  const sep = Math.max(p.eBall * vn, V_SEP);
  const jn = 0.5 * (vn + sep); // per unit mass
  // Surface velocity of a relative to b at the contact: v_rel + R (wa + wb) x n
  const sx = a.wx + b.wx;
  const sy = a.wy + b.wy;
  const sz = a.wz + b.wz;
  let ux = rx - vn * nx + p.R * (sy * nz - sz * ny);
  let uy = ry - vn * ny + p.R * (sz * nx - sx * nz);
  let uz = rz - vn * nz + p.R * (sx * ny - sy * nx);
  const u = Math.sqrt(ux * ux + uy * uy + uz * uz);
  a.vx -= jn * nx;
  a.vy -= jn * ny;
  a.vz -= jn * nz;
  b.vx += jn * nx;
  b.vy += jn * ny;
  b.vz += jn * nz;
  if (u > 1e-12) {
    const mu = p.muBallA + p.muBallB * Math.exp(-p.muBallC * u);
    // 7/m is the inverse tangential mass of two solid spheres: u/7 stops slip exactly.
    const jt = Math.min(mu * jn, u / 7);
    ux *= jt / u;
    uy *= jt / u;
    uz *= jt / u;
    a.vx -= ux;
    a.vy -= uy;
    a.vz -= uz;
    b.vx += ux;
    b.vy += uy;
    b.vz += uz;
    // Both balls receive the same torque: R n x (-J) on a and (-R n) x J on b.
    const h = 5 / (2 * p.R);
    const tx = h * (ny * uz - nz * uy);
    const ty = h * (nz * ux - nx * uz);
    const tz = h * (nx * uy - ny * ux);
    a.wx -= tx;
    a.wy -= ty;
    a.wz -= tz;
    b.wx -= tx;
    b.wy -= ty;
    b.wz -= tz;
  }
  return vn;
}

const N_STEPS = 240;

/**
 * Mathavan, Jackson & Parkin (2010): numerical impulse integration of a ball on the cloth against a rigid
 * cushion, with simultaneous slip at the nose and at the cloth. (nx, ny) points from the cushion to the ball.
 * Equations re-derived from the contact geometry and cross-checked with pooltool's published description.
 */
export function cushionGrounded(b: Ball, nx: number, ny: number, noseH: number, p: PhysicsParams): number {
  const R = p.R;
  const sin = (noseH - R) / R;
  const cos = Math.sqrt(1 - sin * sin);
  // Local frame: Y into the cushion, X tangential, Z up. X = Y x Z.
  const Yx = -nx;
  const Yy = -ny;
  const Xx = Yy;
  const Xy = -Yx;
  let vx = b.vx * Xx + b.vy * Xy;
  let vy = b.vx * Yx + b.vy * Yy;
  let wx = b.wx * Xx + b.wy * Xy;
  let wy = b.wx * Yx + b.wy * Yy;
  let wz = b.wz;
  const vn = vy;
  if (vn > V_SEP) {
    const k = 5 / (2 * R);
    const mw = p.muCushion;
    const ms = p.muSlide;
    const eps = (2 * vn) / N_STEPS;
    let work = 0;
    let target = Infinity;
    // The fraction of normal impulse that decelerates vy is close to cos; 1/cos keeps N_STEPS honest.
    let dp = vn / (N_STEPS * cos);
    for (let i = 0; i < 20 * N_STEPS; i++) {
      const uix = vx + wy * R * sin - wz * R * cos;
      const uiy = -vy * sin + wx * R;
      const ucx = vx - wy * R;
      const ucy = vy + wx * R;
      const ui = Math.max(Math.hypot(uix, uiy), eps);
      const uc = Math.max(Math.hypot(ucx, ucy), eps);
      const ca = uix / ui;
      const sa = uiy / ui;
      const cc = ucx / uc;
      const sc = ucy / uc;
      const N = Math.max(0, sin + mw * sa * cos); // cloth reaction per unit cushion impulse
      const dvy = cos - mw * sin * sa + ms * sc * N;
      let h = dp;
      if (target === Infinity && vy - dvy * h <= 0) {
        h = Math.max(vy / dvy, 0);
      } else if (target !== Infinity) {
        const rate = -(vy - 0.5 * dvy * h) * cos;
        if (work + rate * h >= target) h = Math.max(0, (target - work) / rate);
      }
      const vy0 = vy;
      vx -= (mw * ca + ms * cc * N) * h;
      vy -= dvy * h;
      wx -= k * (mw * sa + ms * sc * N) * h;
      wy -= k * (mw * ca * sin - ms * cc * N) * h;
      wz += k * mw * ca * cos * h;
      work += Math.abs(0.5 * (vy + vy0)) * cos * h;
      if (target === Infinity) {
        if (vy <= 1e-12) {
          target = p.eCushion * p.eCushion * work;
          work = 0;
          vy = Math.min(vy, 0);
          dp *= p.eCushion;
          if (target <= 0) break;
        }
      } else if (work >= target * (1 - 1e-9)) break;
    }
  }
  if (vy > -V_SEP) vy = -V_SEP;
  b.vx = vx * Xx + vy * Yx;
  b.vy = vx * Xy + vy * Yy;
  b.wx = wx * Xx + wy * Yx;
  b.wy = wx * Xy + wy * Yy;
  b.wz = wz;
  return vn;
}

/** Cushion contact for a ball with no cloth under it: rigid impulse with Coulomb friction, full 3D normal. */
export function cushionFree(b: Ball, nx: number, ny: number, nz: number, p: PhysicsParams): number {
  const vn = -(b.vx * nx + b.vy * ny + b.vz * nz);
  if (vn <= 0) return 0;
  const jn = vn + Math.max(p.eCushion * vn, V_SEP);
  // Contact at -R n: surface velocity = v + w x (-R n)
  const ux = b.vx + vn * nx - p.R * (b.wy * nz - b.wz * ny);
  const uy = b.vy + vn * ny - p.R * (b.wz * nx - b.wx * nz);
  const uz = b.vz + vn * nz - p.R * (b.wx * ny - b.wy * nx);
  const u = Math.sqrt(ux * ux + uy * uy + uz * uz);
  b.vx += jn * nx;
  b.vy += jn * ny;
  b.vz += jn * nz;
  if (u > 1e-12) {
    const j = Math.min(p.muCushion * jn, (2 / 7) * u) / u;
    const jx = -j * ux;
    const jy = -j * uy;
    const jz = -j * uz;
    b.vx += jx;
    b.vy += jy;
    b.vz += jz;
    const h = -5 / (2 * p.R);
    b.wx += h * (ny * jz - nz * jy);
    b.wy += h * (nz * jx - nx * jz);
    b.wz += h * (nx * jy - ny * jx);
  }
  return vn;
}

/** After an impact, decide whether a supported ball stays down, bounces or takes off. */
export function settleVertical(b: Ball, p: PhysicsParams): void {
  if (b.s === S.Falling) return;
  const grounded = b.s < S.Airborne;
  if (!grounded) return;
  if (b.vz < 0) bounceOnSurface(b, p);
  if (b.vz >= p.hopMin) b.s = S.Airborne;
  else {
    b.vz = 0;
    b.s = S.Sliding;
  }
}
