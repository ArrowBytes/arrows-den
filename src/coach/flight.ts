import { S } from '../physics/ball';
import type { BallPos, PhysicsParams, SimResult } from '../physics';

export interface Flight {
  /** Height profile: distance along the ground from the cue ball's start, and height of the ball's underside. */
  profile: { d: number; h: number }[];
  apex: number;
  apexAt: number;
  /** First landing, metres from the start; null when it hits something in the air. */
  landing: number | null;
  /** Balls under or beside the flight path with the gap between surfaces at the closest moment. */
  obstacles: { id: number; d: number; clearance: number }[];
}

/** Describe the cue ball's first hop from the simulation, or null if it stays on the cloth. */
export function describeFlight(balls: readonly BallPos[], r: SimResult, p: PhysicsParams): Flight | null {
  const segs = r.paths.get(0);
  const start = balls.find((b) => b.id === 0);
  const s = segs?.find((q) => q.s === S.Airborne);
  if (!segs || !start || !s || s.vz <= 0) return null;
  const end = Math.min(s.t1, r.duration || Infinity);
  const T = end - s.t0;
  if (T < 0.02) return null;
  const at = (t: number): { x: number; y: number; z: number } => ({
    x: s.x + s.vx * t,
    y: s.y + s.vy * t,
    z: s.z + s.vz * t + 0.5 * s.az * t * t,
  });
  const dist = (q: { x: number; y: number }): number => Math.hypot(q.x - start.x, q.y - start.y);
  const profile = Array.from({ length: 41 }, (_, i) => {
    const q = at((T * i) / 40);
    return { d: dist(q), h: q.z - p.R };
  });
  const tApex = Math.min(T, s.vz / p.g);
  const top = at(tApex);
  // Measure against the whole hop, as if nothing were in the way, so a clipped ball reports how much height is missing.
  const full = Math.max(T, (s.vz + Math.sqrt(s.vz * s.vz + 2 * p.g * Math.max(0, s.z - p.R))) / p.g);
  const obstacles = balls
    .filter((b) => b.id !== 0)
    .flatMap((b) => {
      let best = Infinity;
      for (let i = 0; i <= 160; i++) {
        const q = at((full * i) / 160);
        best = Math.min(best, Math.hypot(q.x - b.x, q.y - b.y, q.z - p.R) - 2 * p.R);
      }
      const speed = Math.hypot(s.vx, s.vy) || 1;
      const lateral = Math.abs((b.x - s.x) * s.vy - (b.y - s.y) * s.vx) / speed;
      const along = ((b.x - s.x) * s.vx + (b.y - s.y) * s.vy) / speed;
      return lateral < 2 * p.R && along > 0 && along < speed * full + 2 * p.R
        ? [{ id: b.id, d: dist(b), clearance: best }]
        : [];
    });
  const land = r.events.find(
    (e) => (e.type === 'land' || e.type === 'ball' || e.type === 'cushion') && e.t >= end - 1e-9,
  );
  return {
    profile,
    apex: top.z - p.R,
    apexAt: dist(top),
    landing: land?.type === 'land' ? dist(at(T)) : null,
    obstacles: obstacles.sort((a, b) => a.d - b.d),
  };
}

/** Sideways bow of the cue ball's path before contact, metres; positive curves left. */
export function curveAmount(r: SimResult, aim: number, until: number): number {
  let best = 0;
  const segs = r.paths.get(0) ?? [];
  const s0 = segs[0];
  if (!s0) return 0;
  const pts: [number, number][] = [];
  for (const s of segs) {
    if (s.t0 > until || s.s >= S.Falling) break;
    const T = Math.min(s.t1, until) - s.t0;
    if (!Number.isFinite(T)) break;
    for (let i = 1; i <= 8; i++) {
      const t = (T * i) / 8;
      const ex = s.x + s.vx * t + 0.5 * s.ax * t * t;
      const ey = s.y + s.vy * t + 0.5 * s.ay * t * t;
      pts.push([ex, ey]);
    }
  }
  const dx = Math.cos(aim);
  const dy = Math.sin(aim);
  for (const [x, y] of pts) {
    const off = dx * (y - s0.y) - dy * (x - s0.x);
    if (Math.abs(off) > Math.abs(best)) best = off;
  }
  return best;
}
