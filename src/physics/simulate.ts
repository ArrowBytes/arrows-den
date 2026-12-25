import { advance, classify, energy, inPlay, moving, newBall, S, type Ball } from './ball';
import { CLUSTER_SPEED, findCluster, resolveCluster } from './cluster';
import { collideBalls, cushionFree, cushionGrounded, settleVertical } from './collide';
import type { PhysicsParams } from './constants';
import { applyStrike, cueFollowSpeed, type Shot, type StrikeResult } from './cue';
import { downCrossings } from './poly';
import { insideNoses, pocketZone, type RailId, type Table } from './table';

export interface BallPos {
  id: number;
  x: number;
  y: number;
}

export type SimEvent =
  | {
      t: number;
      type: 'ball';
      a: number;
      b: number;
      speed: number;
      ax: number;
      ay: number;
      az: number;
      bx: number;
      by: number;
      bz: number;
    }
  | {
      t: number;
      type: 'cushion';
      ball: number;
      rail: RailId;
      part: 'nose' | 'facing' | 'point' | 'top';
      speed: number;
      x: number;
      y: number;
    }
  | { t: number; type: 'roll' | 'stop' | 'spin-stop'; ball: number; x: number; y: number }
  | { t: number; type: 'land'; ball: number; speed: number; x: number; y: number; on: 'bed' | 'rail' }
  | { t: number; type: 'drop'; ball: number; pocket: number }
  | { t: number; type: 'pocket'; ball: number; pocket: number; speed: number }
  | { t: number; type: 'off'; ball: number; x: number; y: number };

/** One closed-form piece of a ball's path, enough to evaluate its state at any time inside it. */
export interface Segment {
  t0: number;
  t1: number;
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
}

export interface SimResult {
  events: SimEvent[];
  balls: Ball[];
  /** Per ball id, when recording is on. */
  paths: Map<number, Segment[]>;
  duration: number;
  strike: StrikeResult | null;
  /** The cue would catch the cue ball again after its first contact. */
  doubleHit: boolean;
  truncated: boolean;
}

export interface SimOptions {
  record?: boolean;
  /** Return true to stop early (aim solving, coach). */
  until?: (e: SimEvent) => boolean;
  /** Test hook: called after every event. */
  onStep?: (balls: readonly Ball[], t: number, e: SimEvent | null) => void;
  maxEvents?: number;
}

const enum K {
  None,
  Self,
  Pair,
  Cushion,
  EnterHole,
  LeaveHole,
  Captured,
  Land,
  RailInner,
  RailOuter,
  BackLiner,
}

const TOUCH = 1e-9;
const roots: number[] = [];

export function simulate(
  start: readonly BallPos[],
  shot: Shot | null,
  table: Table,
  p: PhysicsParams,
  opts: SimOptions = {},
): SimResult {
  const balls = start.map((b) => newBall(b.id, b.x, b.y, p.R));
  let strikeResult: StrikeResult | null = null;
  const cue = balls.find((b) => b.id === 0);
  if (shot && cue) strikeResult = applyStrike(cue, shot, p);
  return run(balls, table, p, opts, shot, strikeResult);
}

/** Run from arbitrary ball states. Balls are mutated. */
export function run(
  balls: Ball[],
  table: Table,
  p: PhysicsParams,
  opts: SimOptions = {},
  shot: Shot | null = null,
  strikeResult: StrikeResult | null = null,
): SimResult {
  const n = balls.length;
  const { R } = p;
  const D = 2 * R;
  const D2 = D * D;
  const events: SimEvent[] = [];
  const paths = new Map<number, Segment[]>();
  const record = opts.record ?? false;
  const maxEvents = opts.maxEvents ?? 30000;
  if (record) for (const b of balls) paths.set(b.id, []);
  let now = 0;
  let count = 0;
  let truncated = false;
  let doubleHit = false;
  let cueHit = false;
  const cueX0 = balls.find((b) => b.id === 0)?.x ?? 0;
  const cueY0 = balls.find((b) => b.id === 0)?.y ?? 0;

  // Cached absolute event times.
  const selfT = new Float64Array(n);
  const selfK = new Uint8Array(n);
  const selfI = new Int32Array(n);
  const pairT = new Float64Array(n * n).fill(Infinity);

  const openSegment = (b: Ball): void => {
    if (!record) return;
    const list = paths.get(b.id)!;
    const last = list[list.length - 1];
    if (last) {
      last.t1 = now;
      if (last.t0 === now) list.pop();
    }
    list.push({
      t0: now,
      t1: Infinity,
      s: b.s,
      x: b.x,
      y: b.y,
      z: b.z,
      vx: b.vx,
      vy: b.vy,
      vz: b.vz,
      wx: b.wx,
      wy: b.wy,
      wz: b.wz,
      ax: b.ax,
      ay: b.ay,
      az: b.az,
      bx: b.bx,
      by: b.by,
    });
  };

  const consider = (i: number, t: number, k: K, idx = 0): void => {
    if (t < selfT[i]!) {
      selfT[i] = t;
      selfK[i] = k;
      selfI[i] = idx;
    }
  };

  /** Horizon for searching this ball's current segment. */
  const horizon = (b: Ball): number => (b.tEnd === Infinity ? (b.s >= S.Airborne ? 5 : Infinity) : b.tEnd);

  const cushionTimes = (i: number, b: Ball, T: number): void => {
    const speed = Math.hypot(b.vx, b.vy);
    const acc = Math.hypot(b.ax, b.ay);
    const sweep = speed * T + 0.5 * acc * T * T;
    const margin = R + sweep;
    if (Math.abs(b.x) + margin < table.halfL - 0.09 && Math.abs(b.y) + margin < table.halfW) return;
    const air = b.s === S.Airborne;
    const rho = table.reach;
    for (const c of table.cushions) {
      if (c.kind === 'line') {
        const d = (b.x - c.px) * c.nx + (b.y - c.py) * c.ny;
        if (d - R > sweep || d < -0.2) continue;
        const dv = b.vx * c.nx + b.vy * c.ny;
        const da = 0.5 * (b.ax * c.nx + b.ay * c.ny);
        const s0 = (b.x - c.px) * c.tx + (b.y - c.py) * c.ty;
        const sv = b.vx * c.tx + b.vy * c.ty;
        const sa = 0.5 * (b.ax * c.tx + b.ay * c.ty);
        if (air) {
          const h = b.z - table.noseH;
          const half = 0.5 * b.az;
          const c0 = d * d + h * h - R * R;
          if (d < 0 && h < R) continue;
          const rate = 2 * (d * dv + h * b.vz);
          if (c0 < TOUCH * R && rate < -1e-9 && s0 >= -TOUCH && s0 <= c.len + TOUCH && d > 0) {
            consider(i, now, K.Cushion, c.id);
            continue;
          }
          downCrossings(
            c0,
            rate,
            dv * dv + b.vz * b.vz + 2 * h * half,
            2 * b.vz * half,
            half * half,
            T,
            roots,
          );
          for (const t of roots) {
            const s = s0 + sv * t;
            if (s >= -TOUCH && s <= c.len + TOUCH && d + dv * t > -1e-6) {
              consider(i, now + t, K.Cushion, c.id);
              break;
            }
          }
        } else {
          const gap = d - rho;
          const within = s0 >= -TOUCH && s0 <= c.len + TOUCH;
          if (within && gap < TOUCH && gap > -1e-4 && (dv < -1e-9 || (dv < 1e-9 && da < -1e-7))) {
            consider(i, now, K.Cushion, c.id);
            continue;
          }
          if (dv >= 0 && da >= 0) continue;
          downCrossings(gap, dv, da, 0, 0, T, roots);
          for (const t of roots) {
            const s = s0 + sv * t + sa * t * t;
            if (s >= -TOUCH && s <= c.len + TOUCH) {
              consider(i, now + t, K.Cushion, c.id);
              break;
            }
          }
        }
      } else {
        const dx = b.x - c.cx;
        const dy = b.y - c.cy;
        const dist = Math.hypot(dx, dy);
        if (dist - c.r - R > sweep) continue;
        const inSpan = (px: number, py: number): boolean => {
          const l = Math.hypot(px, py);
          return px * c.bx + py * c.by >= l * (c.cosHalf - 1e-9);
        };
        if (air) {
          const t = airArc(b, c, T);
          if (t < Infinity) {
            if (inSpan(dx + b.vx * t, dy + b.vy * t)) consider(i, now + t, K.Cushion, c.id);
          }
          continue;
        }
        const rr = c.r + rho;
        const dvn = (dx * b.vx + dy * b.vy) / dist;
        const dan = (dx * b.ax + dy * b.ay) / dist;
        if (
          dist - rr < TOUCH &&
          dist - rr > -1e-4 &&
          (dvn < -1e-9 || (dvn < 1e-9 && dan < -1e-7)) &&
          inSpan(dx, dy)
        ) {
          consider(i, now, K.Cushion, c.id);
          continue;
        }
        const hx = 0.5 * b.ax;
        const hy = 0.5 * b.ay;
        downCrossings(
          dist * dist - rr * rr,
          2 * (dx * b.vx + dy * b.vy),
          b.vx * b.vx + b.vy * b.vy + 2 * (dx * hx + dy * hy),
          2 * (b.vx * hx + b.vy * hy),
          hx * hx + hy * hy,
          T,
          roots,
        );
        for (const t of roots) {
          if (inSpan(dx + b.vx * t + hx * t * t, dy + b.vy * t + hy * t * t)) {
            consider(i, now + t, K.Cushion, c.id);
            break;
          }
        }
      }
    }
  };

  /** Airborne ball against a rounded pocket point: conservative advancement on the exact distance. */
  const airArc = (b: Ball, c: { cx: number; cy: number; r: number }, T: number): number => {
    let t = 0;
    for (let k = 0; k < 400 && t <= T; k++) {
      const x = b.x + b.vx * t - c.cx;
      const y = b.y + b.vy * t - c.cy;
      const z = b.z + b.vz * t + 0.5 * b.az * t * t - table.noseH;
      const vz = b.vz + b.az * t;
      const l = Math.hypot(x, y);
      const h = l - c.r;
      if (h < 0) return Infinity; // over the rail: handled by the rail top
      const d = Math.hypot(h, z);
      const g = d - R;
      if (g < 1e-10) {
        const rate = ((h * (x * b.vx + y * b.vy)) / l + z * vz) / d;
        if (rate < -1e-9) return t;
        t += 1e-4;
        continue;
      }
      const vmax = Math.hypot(b.vx, b.vy) + Math.abs(vz) + p.g * 0.05 + 1e-6;
      t += Math.min(0.05, Math.max(g / vmax, 1e-10));
    }
    return Infinity;
  };

  const holeTimes = (i: number, b: Ball, T: number): void => {
    const hx = 0.5 * b.ax;
    const hy = 0.5 * b.ay;
    const sweep = Math.hypot(b.vx, b.vy) * T + Math.hypot(hx, hy) * T * T;
    for (const q of table.pockets) {
      const dx = b.x - q.hx;
      const dy = b.y - q.hy;
      const dist = Math.hypot(dx, dy);
      if (dist - q.hr > sweep) continue;
      if (dist < q.hr - 1e-9) {
        consider(i, now, K.EnterHole, q.id);
        continue;
      }
      downCrossings(
        dist * dist - q.hr * q.hr,
        2 * (dx * b.vx + dy * b.vy),
        b.vx * b.vx + b.vy * b.vy + 2 * (dx * hx + dy * hy),
        2 * (b.vx * hx + b.vy * hy),
        hx * hx + hy * hy,
        T,
        roots,
      );
      if (roots.length) consider(i, now + roots[0]!, K.EnterHole, q.id);
    }
  };

  const computeSelf = (i: number): void => {
    const b = balls[i]!;
    selfT[i] = Infinity;
    selfK[i] = K.None;
    if (b.s === S.Stationary || b.s >= S.Pocketed) return;
    if (b.tEnd !== Infinity) consider(i, now + b.tEnd, K.Self);
    if (b.s === S.Spinning) return;
    let T = horizon(b);

    if (b.s === S.Falling) {
      const q = table.pockets[b.pocket]!;
      // Below the slate surface: the ball can no longer come out.
      downCrossings(b.z, b.vz, 0.5 * b.az, 0, 0, 5, roots);
      T = roots[0] ?? 0;
      consider(i, now + T, K.Captured, q.id);
      const ds = b.vx * q.ax + b.vy * q.ay;
      const s0 = (b.x - q.mx) * q.ax + (b.y - q.my) * q.ay;
      if (ds > 0) consider(i, now + Math.max(0, (q.back - s0) / ds), K.Captured, q.id);
      const dx = b.x - q.hx;
      const dy = b.y - q.hy;
      const vv = b.vx * b.vx + b.vy * b.vy;
      if (vv > 1e-16) {
        const m = dx * b.vx + dy * b.vy;
        const disc = m * m - vv * (dx * dx + dy * dy - q.hr * q.hr);
        const t = (-m + Math.sqrt(Math.max(0, disc))) / vv;
        consider(i, now + Math.max(t, 0), K.LeaveHole, q.id);
      }
      cushionTimes(i, b, selfT[i]! - now);
      return;
    }

    if (b.s === S.Airborne) {
      downCrossings(b.z - R - b.floor, b.vz, 0.5 * b.az, 0, 0, 5, roots);
      T = roots[0] ?? 0;
      consider(i, now + T, K.Land, 0);
      const railZ = table.noseH + R;
      if (b.floor === 0 && !b.skipRail && (b.z > railZ || b.vz > 0)) {
        downCrossings(b.z - railZ, b.vz, 0.5 * b.az, 0, 0, T, roots);
        if (roots.length) {
          const t = roots[0]!;
          const x = b.x + b.vx * t;
          const y = b.y + b.vy * t;
          if (!insideNoses(table, x, y) && pocketZone(table, x, y) < 0) consider(i, now + t, K.Land, 1);
        }
      }
      if (b.floor === 0 && !b.skipRail) cushionTimes(i, b, T);
      // Pocket back liner stops anything lower than the rail top.
      for (const q of table.pockets) {
        const ds = b.vx * q.ax + b.vy * q.ay;
        const s0 = (b.x - q.mx) * q.ax + (b.y - q.my) * q.ay;
        const t = (q.back - s0) / ds;
        if (ds > 0 && t >= 0 && t < T) {
          const lat = (b.x + b.vx * t - q.mx) * q.ay - (b.y + b.vy * t - q.my) * q.ax;
          const z = b.z + b.vz * t + 0.5 * b.az * t * t;
          if (Math.abs(lat) < q.halfMouth && z < railZ) consider(i, now + t, K.BackLiner, q.id);
        }
      }
      return;
    }

    holeTimes(i, b, T);
    if (b.floor === 0) {
      cushionTimes(i, b, Math.min(T, selfT[i]! - now));
      return;
    }
    // On top of the rail: watch the inner and outer edges.
    const { halfL: hl, halfW: hw, railWidth: rw } = table;
    const edge = (h: number, pos: number, v: number, a: number, k: K, inward: boolean): void => {
      const sgn = pos >= 0 ? 1 : -1;
      const g = inward ? sgn * pos - h : h - sgn * pos;
      if (g < 0) return;
      const dir = inward ? sgn : -sgn;
      downCrossings(Math.max(g, 1e-15), dir * v, 0.5 * dir * a, 0, 0, T, roots);
      for (const t of roots) {
        const x = b.x + b.vx * t + 0.5 * b.ax * t * t;
        const y = b.y + b.vy * t + 0.5 * b.ay * t * t;
        if (!inward || (Math.abs(x) < hl + 1e-7 && Math.abs(y) < hw + 1e-7)) {
          consider(i, now + t, k);
          break;
        }
      }
    };
    edge(hl, b.x, b.vx, b.ax, K.RailInner, true);
    edge(hw, b.y, b.vy, b.ay, K.RailInner, true);
    edge(hl + rw, b.x, b.vx, b.ax, K.RailOuter, false);
    edge(hw + rw, b.y, b.vy, b.ay, K.RailOuter, false);
  };

  const computePair = (i: number, j: number): void => {
    const a = balls[i]!;
    const b = balls[j]!;
    const key = i < j ? i * n + j : j * n + i;
    pairT[key] = Infinity;
    if (!inPlay(a) || !inPlay(b) || (!moving(a) && !moving(b))) return;
    const T = Math.min(horizon(a), horizon(b), 60);
    const x = b.x - a.x;
    const y = b.y - a.y;
    const z = b.z - a.z;
    const vx = b.vx - a.vx;
    const vy = b.vy - a.vy;
    const vz = b.vz - a.vz;
    const hx = 0.5 * (b.ax - a.ax);
    const hy = 0.5 * (b.ay - a.ay);
    const hz = 0.5 * (b.az - a.az);
    const d2 = x * x + y * y + z * z;
    const d = Math.sqrt(d2);
    const vv = vx * vx + vy * vy + vz * vz;
    const hh = hx * hx + hy * hy + hz * hz;
    if (d - D > Math.sqrt(vv) * T + Math.sqrt(hh) * T * T) return;
    const rv = x * vx + y * vy + z * vz;
    const rh = x * hx + y * hy + z * hz;
    if (d - D < TOUCH && (rv < -1e-9 * d || (rv < 1e-9 * d && rh < -1e-7 * d))) {
      pairT[key] = now;
      return;
    }
    downCrossings(d2 - D2, 2 * rv, vv + 2 * rh, 2 * (vx * hx + vy * hy + vz * hz), hh, T, roots);
    if (roots.length) pairT[key] = now + roots[0]!;
  };

  const refresh = (i: number): void => {
    computeSelf(i);
    for (let j = 0; j < n; j++) if (j !== i) computePair(i, j);
  };

  const emit = (e: SimEvent): boolean => {
    events.push(e);
    return opts.until?.(e) ?? false;
  };

  const remove = (b: Ball, s: S.Pocketed | S.Off): void => {
    b.s = s;
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = b.ax = b.ay = b.az = b.bx = b.by = 0;
    b.tEnd = Infinity;
  };

  const capture = (b: Ball, pocket: number): boolean => {
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    b.pocket = pocket;
    remove(b, S.Pocketed);
    return emit({ t: now, type: 'pocket', ball: b.id, pocket, speed });
  };

  for (const b of balls) {
    classify(b, p);
    openSegment(b);
  }
  for (let i = 0; i < n; i++) {
    computeSelf(i);
    for (let j = i + 1; j < n; j++) computePair(i, j);
  }
  opts.onStep?.(balls, 0, null);

  for (;;) {
    let best = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < n; i++) {
      if (selfT[i]! < best) {
        best = selfT[i]!;
        bi = i;
        bj = -1;
      }
      const row = i * n;
      for (let j = i + 1; j < n; j++) {
        if (pairT[row + j]! < best) {
          best = pairT[row + j]!;
          bi = i;
          bj = j;
        }
      }
    }
    if (bi < 0) break;
    if (++count > maxEvents) {
      truncated = true;
      break;
    }
    const dt = best - now;
    if (dt > 0) {
      for (const b of balls) if (b.s !== S.Stationary && b.s < S.Pocketed) advance(b, dt, p);
      now = best;
    }
    let stop = false;
    const first = events.length;
    if (bj >= 0) {
      const a = balls[bi]!;
      const b = balls[bj]!;
      const firstCueHit = !cueHit && shot !== null && (a.id === 0 || b.id === 0);
      const c = a.id === 0 ? a : b;
      const gone = firstCueHit ? Math.hypot(c.x - cueX0, c.y - cueY0) : 0;
      const contact = (q: Ball, r: Ball, speed: number): boolean =>
        emit({
          t: now,
          type: 'ball',
          a: q.id,
          b: r.id,
          speed,
          ax: q.x,
          ay: q.y,
          az: q.z,
          bx: r.x,
          by: r.y,
          bz: r.z,
        });
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const closing =
        ((a.vx - b.vx) * (b.x - a.x) + (a.vy - b.vy) * (b.y - a.y) + (a.vz - b.vz) * (b.z - a.z)) / dist;
      let group = closing > CLUSTER_SPEED ? findCluster(balls, [bi, bj], p) : [bi, bj];
      if (group.length > 2) {
        const hits = resolveCluster(balls, group, p);
        for (const h of hits) stop = contact(balls[h.i]!, balls[h.j]!, h.speed) || stop;
      } else {
        group = [bi, bj];
        const speed = collideBalls(a, b, p);
        stop = contact(a, b, speed);
      }
      if (firstCueHit && shot) {
        cueHit = true;
        const forward = c.vx * Math.cos(shot.aim) + c.vy * Math.sin(shot.aim);
        doubleHit =
          gone > 1e-6 &&
          gone < 0.025 &&
          shot.elevation < 0.7 &&
          forward < 0.8 * cueFollowSpeed(shot, p) * Math.cos(shot.elevation);
      }
      for (const i of group) {
        const q = balls[i]!;
        settleVertical(q, p);
        classify(q, p);
        openSegment(q);
      }
      for (const i of group) refresh(i);
    } else {
      const b = balls[bi]!;
      const k = selfK[bi]! as K;
      const idx = selfI[bi]!;
      switch (k) {
        case K.Self: {
          const was = b.s;
          if (was === S.Sliding) {
            // Remove rounding residue so the ball rolls exactly.
            b.wx = -b.vy / R;
            b.wy = b.vx / R;
          } else if (was === S.Rolling) {
            b.vx = b.vy = b.wx = b.wy = 0;
          } else b.wz = 0;
          b.tEnd = Infinity;
          classify(b, p);
          const ty =
            b.s === S.Rolling ? 'roll' : b.s === S.Stationary && was === S.Spinning ? 'spin-stop' : 'stop';
          stop = emit({ t: now, type: ty, ball: b.id, x: b.x, y: b.y });
          if (b.floor > 0 && b.s === S.Stationary) {
            remove(b, S.Off);
            stop = emit({ t: now, type: 'off', ball: b.id, x: b.x, y: b.y }) || stop;
          }
          break;
        }
        case K.Cushion: {
          const c = table.cushions[idx]!;
          let nx: number;
          let ny: number;
          let d: number;
          if (c.kind === 'line') {
            nx = c.nx;
            ny = c.ny;
            d = (b.x - c.px) * nx + (b.y - c.py) * ny;
          } else {
            const l = Math.hypot(b.x - c.cx, b.y - c.cy);
            nx = (b.x - c.cx) / l;
            ny = (b.y - c.cy) / l;
            d = l - c.r;
          }
          let speed: number;
          if (b.s === S.Airborne) {
            const h = b.z - table.noseH;
            const l = Math.hypot(d, h);
            speed = cushionFree(b, (nx * d) / l, (ny * d) / l, h / l, p);
          } else if (b.s === S.Falling) {
            speed = cushionFree(b, nx, ny, 0, p);
          } else {
            speed = cushionGrounded(b, nx, ny, table.noseH, p);
            settleVertical(b, p);
          }
          stop = emit({
            t: now,
            type: 'cushion',
            ball: b.id,
            rail: c.rail,
            part: c.part,
            speed,
            x: b.x,
            y: b.y,
          });
          break;
        }
        case K.EnterHole:
          b.s = S.Falling;
          b.floor = 0;
          b.pocket = idx;
          b.vz = 0;
          stop = emit({ t: now, type: 'drop', ball: b.id, pocket: idx });
          break;
        case K.LeaveHole: {
          // Climbing back over the slate edge costs the height lost; too deep and it is caught.
          const depth = R - b.z;
          const v2 = b.vx * b.vx + b.vy * b.vy;
          const left = v2 - 2 * p.g * Math.max(0, depth);
          // Only the table side of the hole has a slate edge to climb; elsewhere the liner stops the ball.
          const o = table.pockets[idx]!;
          const openSide = (b.x - o.hx) * o.ax + (b.y - o.hy) * o.ay < -0.3 * o.hr;
          if (openSide && depth < 0.3 * R && left > 0) {
            const f = Math.sqrt(left / v2);
            b.vx *= f;
            b.vy *= f;
            b.z = Math.max(R, b.z);
            b.vz = 0;
            b.s = S.Sliding;
            // Step a hair outside so the drop circle is not re-entered by rounding.
            const q = table.pockets[idx]!;
            const l = Math.hypot(b.x - q.hx, b.y - q.hy);
            b.x += ((b.x - q.hx) / l) * 1e-8;
            b.y += ((b.y - q.hy) / l) * 1e-8;
            b.pocket = -1;
          } else stop = capture(b, idx);
          break;
        }
        case K.Captured:
        case K.BackLiner:
          stop = capture(b, idx);
          break;
        case K.Land: {
          const { halfL: hl, halfW: hw, railWidth: rw } = table;
          const out = Math.abs(b.x) > hl + rw || Math.abs(b.y) > hw + rw;
          const speed = -b.vz;
          if (out) {
            remove(b, S.Off);
            stop = emit({ t: now, type: 'off', ball: b.id, x: b.x, y: b.y });
            break;
          }
          if (idx === 1) b.floor = table.noseH;
          if (b.floor > 0 && insideNoses(table, b.x, b.y)) {
            // Bounced off the rail top and back over the bed.
            b.floor = 0;
            b.skipRail = true;
            break;
          }
          b.skipRail = false;
          if (b.floor === 0) {
            const q = table.pockets.find((o) => Math.hypot(b.x - o.hx, b.y - o.hy) < o.hr);
            if (q) {
              b.s = S.Falling;
              b.pocket = q.id;
              stop = emit({ t: now, type: 'drop', ball: b.id, pocket: q.id });
              break;
            }
          }
          b.z = R + b.floor;
          b.s = S.Sliding;
          settleVertical(b, p);
          stop = emit({
            t: now,
            type: 'land',
            ball: b.id,
            speed,
            x: b.x,
            y: b.y,
            on: b.floor > 0 ? 'rail' : 'bed',
          });
          break;
        }
        case K.RailInner:
          b.s = S.Airborne;
          b.floor = 0;
          b.skipRail = true;
          b.vz = 0;
          break;
        case K.RailOuter:
          remove(b, S.Off);
          stop = emit({ t: now, type: 'off', ball: b.id, x: b.x, y: b.y });
          break;
        default:
          break;
      }
      classify(b, p);
      openSegment(b);
      refresh(bi);
    }
    opts.onStep?.(balls, now, events.length > first ? events[events.length - 1]! : null);
    if (stop) break;
  }
  if (record) for (const list of paths.values()) if (list.length) list[list.length - 1]!.t1 = Infinity;
  return { events, balls, paths, duration: now, strike: strikeResult, doubleHit, truncated };
}

export const totalEnergy = (balls: readonly Ball[], p: PhysicsParams): number =>
  balls.reduce((e, b) => e + energy(b, p), 0);

export interface Pose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  s: S;
}

/** State on a recorded segment at absolute time t. */
export function poseAt(seg: Segment, t: number, p: PhysicsParams, out: Pose): Pose {
  const dt = Math.max(0, Math.min(t, seg.t1) - seg.t0);
  out.x = seg.x + seg.vx * dt + 0.5 * seg.ax * dt * dt;
  out.y = seg.y + seg.vy * dt + 0.5 * seg.ay * dt * dt;
  out.z = seg.z + seg.vz * dt + 0.5 * seg.az * dt * dt;
  out.vx = seg.vx + seg.ax * dt;
  out.vy = seg.vy + seg.ay * dt;
  out.vz = seg.vz + seg.az * dt;
  out.wx = seg.wx + seg.bx * dt;
  out.wy = seg.wy + seg.by * dt;
  const d = seg.s >= S.Airborne ? 0 : p.spinDecel * dt;
  out.wz = seg.wz > 0 ? Math.max(0, seg.wz - d) : Math.min(0, seg.wz + d);
  out.s = seg.s;
  return out;
}

export function segmentIndexAt(list: readonly Segment[], t: number): number {
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid]!.t0 <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
