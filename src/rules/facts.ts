import { S } from '../physics/ball';
import type { BallPos, PhysicsParams, RailId, SimResult, Table } from '../physics';

/** Everything the rules need to know about a shot, extracted once from the simulation. */
export interface ShotFacts {
  firstHit: number | null;
  /** Object balls pocketed, in order. */
  pocketed: { ball: number; pocket: number }[];
  scratch: boolean;
  cueOff: boolean;
  /** Object balls driven off the table. */
  off: number[];
  /** A ball reached a rail or a pocket after the first legal contact. */
  railAfterContact: boolean;
  /** Distinct object balls driven to a rail. */
  objectRails: number;
  /** Object balls whose centre passed the head string or were pocketed (three-ball break rule). */
  breakPoints: number;
  doubleHit: boolean;
  /** Miscued under the ball and hopped it over another. */
  scoop: boolean;
  miscue: boolean;
  /** Cue ball crossed the head string (toward the foot) before its first contact. */
  crossedHeadFirst: boolean;
  /** The first ball contacted lay behind the head string. */
  firstHitBehindHead: boolean;
}

const RAILS: readonly RailId[] = ['head', 'foot', 'left', 'right'];

export function frozenRails(b: BallPos, t: Table): RailId[] {
  const gap = [t.halfL + b.x, t.halfL - b.x, t.halfW - b.y, t.halfW + b.y];
  return RAILS.filter((_, i) => gap[i]! - t.reach < 5e-4);
}

export function extractFacts(
  start: readonly BallPos[],
  r: SimResult,
  t: Table,
  p: PhysicsParams,
  scoopTip = false,
): ShotFacts {
  const from = new Map(start.map((b) => [b.id, b]));
  const frozen = new Map(start.map((b) => [b.id, frozenRails(b, t)]));
  const f: ShotFacts = {
    firstHit: null,
    pocketed: [],
    scratch: false,
    cueOff: false,
    off: [],
    railAfterContact: false,
    objectRails: 0,
    breakPoints: 0,
    doubleHit: r.doubleHit,
    scoop: false,
    miscue: r.strike?.miscue ?? false,
    crossedHeadFirst: false,
    firstHitBehindHead: false,
  };
  const railed = new Set<number>();
  for (const e of r.events) {
    if (e.type === 'ball') {
      if (f.firstHit === null && (e.a === 0 || e.b === 0)) {
        f.firstHit = e.a === 0 ? e.b : e.a;
        f.firstHitBehindHead = (e.a === 0 ? e.bx : e.ax) < t.headX;
      }
    } else if (e.type === 'cushion') {
      const s = from.get(e.ball);
      // A ball frozen to a rail is only "driven" to it after leaving and coming back.
      if (s && frozen.get(e.ball)!.includes(e.rail) && Math.hypot(e.x - s.x, e.y - s.y) < 0.004) continue;
      if (e.ball !== 0) railed.add(e.ball);
      if (f.firstHit !== null) f.railAfterContact = true;
    } else if (e.type === 'pocket') {
      if (e.ball === 0) f.scratch = true;
      else {
        f.pocketed.push({ ball: e.ball, pocket: e.pocket });
        railed.add(e.ball);
      }
      if (f.firstHit !== null) f.railAfterContact = true;
    } else if (e.type === 'off') {
      if (e.ball === 0) f.cueOff = true;
      else {
        f.off.push(e.ball);
        railed.add(e.ball);
      }
      if (f.firstHit !== null) f.railAfterContact = true;
    }
  }
  f.objectRails = railed.size;
  const crossed = new Set(f.pocketed.map((q) => q.ball));
  for (const [id, segs] of r.paths) {
    if (id === 0) {
      const hitT = r.events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0))?.t ?? Infinity;
      f.crossedHeadFirst = segs.some(
        (s) => s.t0 < hitT && Math.max(s.x, extremeX(s, Math.min(hitT, s.t1), 1)) > t.headX + 1e-6,
      );
      continue;
    }
    if ((from.get(id)?.x ?? -9) > t.headX && segs.some((s) => extremeX(s, s.t1, -1) < t.headX))
      crossed.add(id);
  }
  f.breakPoints = crossed.size;
  if (scoopTip && f.miscue) {
    f.scoop = (r.paths.get(0) ?? []).some(
      (s) => s.s === S.Airborne && s.z + s.vz ** 2 / (2 * p.g) > 1.5 * p.R,
    );
  }
  return f;
}

function extremeX(s: { t0: number; x: number; vx: number; ax: number }, until: number, dir: 1 | -1): number {
  const T = Math.min(until - s.t0, 60);
  const at = (d: number): number => s.x + s.vx * d + 0.5 * s.ax * d * d;
  let best = at(T);
  if (s.ax !== 0) {
    const q = -s.vx / s.ax;
    if (q > 0 && q < T) best = dir > 0 ? Math.max(best, at(q)) : Math.min(best, at(q));
  }
  return best;
}
