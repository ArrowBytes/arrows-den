import type { Ball } from './ball';
import type { PhysicsParams } from './constants';

/**
 * Simultaneous impact of balls that touch or nearly touch (racks, frozen groups).
 *
 * A pool-ball impact lasts 0.2-0.4 ms, so in a tight rack many contacts are compressed at once. Resolving them
 * one pair at a time sends nearly all the energy down the outer rows. Instead, the contact forces themselves are
 * integrated over the impact with Hertz's law, F = k d^1.5, while the balls stay where they are (they move less
 * than the rack gaps matter for direction). Unloading at e^2 of the loading force returns exactly e^2 of the
 * compression energy, so an isolated pair reproduces the ordinary restitution. This resolves an impulse, as the
 * cushion model does; it is not time-stepping of ball motion.
 */
export const CLUSTER_GAP = 3e-4;
/** Below this closing speed contacts barely compress and pairwise resolution is indistinguishable. */
export const CLUSTER_SPEED = 0.05;

/** Hertz stiffness of two phenolic spheres: (4/3) E* sqrt(R/2), E* about 3.2 GPa. */
const E_STAR = 3.2e9;

export interface ClusterContact {
  i: number;
  j: number;
  speed: number;
}

/** Indices of balls connected to `seed` through gaps below CLUSTER_GAP. */
export function findCluster(balls: readonly Ball[], seeds: readonly number[], p: PhysicsParams): number[] {
  const group = [...seeds];
  const limit = 2 * p.R + CLUSTER_GAP;
  for (let k = 0; k < group.length; k++) {
    const a = balls[group[k]!]!;
    for (let j = 0; j < balls.length; j++) {
      const b = balls[j]!;
      if (b.s > 5 || group.includes(j)) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      if (dx * dx + dy * dy + dz * dz < limit * limit) group.push(j);
    }
  }
  return group;
}

/** Resolve the impact in place. Returns the contacts that carried force, in order of first touch. */
export function resolveCluster(
  balls: readonly Ball[],
  group: readonly number[],
  p: PhysicsParams,
): ClusterContact[] {
  interface C {
    i: number;
    j: number;
    nx: number;
    ny: number;
    nz: number;
    d: number;
    max: number;
    first: number;
  }
  const { R, m } = p;
  const cs: C[] = [];
  const limit = 2 * R + CLUSTER_GAP;
  let vmax = 0;
  for (let q = 0; q < group.length; q++) {
    for (let r = q + 1; r < group.length; r++) {
      const i = Math.min(group[q]!, group[r]!);
      const j = Math.max(group[q]!, group[r]!);
      const a = balls[i]!;
      const b = balls[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l >= limit) continue;
      const c = {
        i,
        j,
        nx: dx / l,
        ny: dy / l,
        nz: dz / l,
        d: Math.min(0, 2 * R - l),
        max: 0,
        first: Infinity,
      };
      cs.push(c);
      vmax = Math.max(vmax, (a.vx - b.vx) * c.nx + (a.vy - b.vy) * c.ny + (a.vz - b.vz) * c.nz);
    }
  }
  cs.sort((a, b) => a.i - b.i || a.j - b.j);
  const k = ((4 / 3) * E_STAR * Math.sqrt(R / 2)) / m;
  const eStar = E_STAR;
  const duration = 2.87 * Math.pow((0.25 * m * m) / ((R / 2) * eStar * eStar * vmax), 0.2);
  const dt = duration / 80;
  const e2 = p.eBall * p.eBall;
  const kt = 5 / (2 * R);
  let idle = 0;
  for (let step = 0; step < 4000; step++) {
    let active = false;
    for (const c of cs) {
      const a = balls[c.i]!;
      const b = balls[c.j]!;
      const rx = a.vx - b.vx;
      const ry = a.vy - b.vy;
      const rz = a.vz - b.vz;
      const vn = rx * c.nx + ry * c.ny + rz * c.nz;
      c.d += vn * dt;
      if (c.d <= 0) continue;
      active = true;
      if (c.first === Infinity) c.first = step;
      if (vn > c.max) c.max = vn;
      const jn = k * c.d * Math.sqrt(c.d) * (vn > 0 ? 1 : e2) * dt;
      const sx = a.wx + b.wx;
      const sy = a.wy + b.wy;
      const sz = a.wz + b.wz;
      let ux = rx - vn * c.nx + R * (sy * c.nz - sz * c.ny);
      let uy = ry - vn * c.ny + R * (sz * c.nx - sx * c.nz);
      let uz = rz - vn * c.nz + R * (sx * c.ny - sy * c.nx);
      const u = Math.sqrt(ux * ux + uy * uy + uz * uz);
      if (u > 1e-12) {
        const j = Math.min((p.muBallA + p.muBallB * Math.exp(-p.muBallC * u)) * jn, u / 7) / u;
        ux *= j;
        uy *= j;
        uz *= j;
        const tx = kt * (c.ny * uz - c.nz * uy);
        const ty = kt * (c.nz * ux - c.nx * uz);
        const tz = kt * (c.nx * uy - c.ny * ux);
        a.wx -= tx;
        a.wy -= ty;
        a.wz -= tz;
        b.wx -= tx;
        b.wy -= ty;
        b.wz -= tz;
      } else ux = uy = uz = 0;
      const jx = jn * c.nx + ux;
      const jy = jn * c.ny + uy;
      const jz = jn * c.nz + uz;
      a.vx -= jx;
      a.vy -= jy;
      a.vz -= jz;
      b.vx += jx;
      b.vy += jy;
      b.vz += jz;
    }
    // Allow a short quiet spell for a ball still crossing a rack gap.
    idle = active ? 0 : idle + 1;
    if (idle > 40) break;
  }
  return cs
    .filter((c) => c.first < Infinity)
    .sort((a, b) => a.first - b.first)
    .map((c) => ({ i: c.i, j: c.j, speed: c.max }));
}
