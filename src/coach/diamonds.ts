import { simulate, type BallPos, type PhysicsParams, type RailId, type Shot, type Table } from '../physics';
import { firstContact, pocketTarget, potted, solveAim, toDeg, toRad, wrap } from './aim';

export type SystemKind = 'kick1' | 'kick2' | 'kick3' | 'bank';
export const SYSTEM_NAMES: Record<SystemKind, string> = {
  kick1: 'One-rail kick',
  kick2: 'Two-rail kick',
  kick3: 'Three-rail kick',
  bank: 'Bank shot',
};

export interface SystemResult {
  kind: SystemKind;
  aim: number;
  /** Textbook path of the ball that uses the rails. */
  points: [number, number][];
  /** Diamond read off the first rail. */
  diamond: number;
  rail: RailId;
  label: string;
  /** What the physics engine says the textbook aim does with the current speed and spin. */
  verdict: string;
  /** Aim that works in the simulation near the textbook line, or null. */
  corrected: number | null;
}

type Pt = [number, number];
const RAIL_NAME: Record<RailId, string> = {
  head: 'head rail',
  foot: 'foot rail',
  left: 'left rail',
  right: 'right rail',
};

/** Ball centres turn at the nose line less the contact reach, so mirror there rather than at the wood. */
const planes = (t: Table): Record<RailId, { axis: 0 | 1; at: number }> => ({
  head: { axis: 0, at: -t.halfL + t.reach },
  foot: { axis: 0, at: t.halfL - t.reach },
  left: { axis: 1, at: t.halfW - t.reach },
  right: { axis: 1, at: -t.halfW + t.reach },
});

const reflect = (q: Pt, r: { axis: 0 | 1; at: number }): Pt =>
  r.axis === 0 ? [2 * r.at - q[0], q[1]] : [q[0], 2 * r.at - q[1]];

/** Equal-angle ("mirror") path from a to b off the given rails, or null when it does not fit on the table. */
export function mirrorPath(a: Pt, b: Pt, rails: readonly RailId[], t: Table): Pt[] | null {
  const pl = planes(t);
  const images: Pt[] = [b];
  for (let i = rails.length - 1; i >= 0; i--) images.unshift(reflect(images[0]!, pl[rails[i]!]!));
  const pts: Pt[] = [a];
  let from = a;
  for (let i = 0; i < rails.length; i++) {
    const r = pl[rails[i]!]!;
    const to = images[i]!;
    const d = to[r.axis] - from[r.axis];
    const k = (r.at - from[r.axis]) / d;
    if (!(k > 1e-6 && k < 1)) return null;
    const q: Pt = [from[0] + k * (to[0] - from[0]), from[1] + k * (to[1] - from[1])];
    if (Math.abs(q[0]) > t.halfL - t.reach + 1e-9 || Math.abs(q[1]) > t.halfW - t.reach + 1e-9) return null;
    // Too close to a pocket to be a rail shot.
    if (t.pockets.some((o) => Math.hypot(q[0] - o.mx, q[1] - o.my) < o.halfMouth + 0.02)) return null;
    pts.push(q);
    from = q;
  }
  pts.push(b);
  return pts;
}

/** Diamond number along a rail, counted from the head or right-hand end. */
export const diamondAt = (q: Pt, rail: RailId, t: Table): number =>
  rail === 'left' || rail === 'right' ? ((q[0] + t.halfL) / t.L) * 8 : ((q[1] + t.halfW) / t.W) * 4;

/**
 * Corner-five system for long-short-long kicks: first-rail diamond = cue-ball number - third-rail diamond, with
 * first and third rails counted from the corner by the second rail. The cue-ball number is 5 in the corner, falls
 * by one half per diamond along the long rail and rises by one per diamond along the short rail.
 */
export function cornerFive(
  cue: Pt,
  target: Pt,
  first: 'left' | 'right',
  second: 'head' | 'foot',
  t: Table,
): Pt[] | null {
  const pl = planes(t);
  const e = second === 'foot' ? 1 : -1;
  const y1 = pl[first].at;
  const y3 = -y1;
  const x2 = pl[second].at;
  const unit = t.L / 8;
  const xAt = (n: number): number => e * (t.halfL - n * unit);
  const cueNumber = (x1: number): number => {
    // Extend the aim line backwards to the rail the cue ball "comes from".
    const k = (y3 - cue[1]) / (y1 - cue[1]);
    const xb = cue[0] + k * (x1 - cue[0]);
    const d = (xb * e + t.halfL) / unit; // diamonds from the far corner
    if (d >= 0) return 5 - 0.5 * d;
    const ks = (-e * t.halfL - cue[0]) / (x1 - cue[0]);
    const yb = cue[1] + ks * (y1 - cue[1]);
    return 5 + Math.abs(yb - y3) / (t.W / 4);
  };
  const path = (n1: number): { pts: Pt[]; miss: number } | null => {
    const p1: Pt = [xAt(n1), y1];
    const n3 = cueNumber(p1[0]) - n1;
    if (n3 < 0.2 || n3 > 7.5) return null;
    const p3: Pt = [xAt(n3), y3];
    // Second-rail point by equal angles between the known first and third points.
    const k = Math.abs(x2 - p1[0]) / (Math.abs(x2 - p1[0]) + Math.abs(x2 - p3[0]));
    const p2: Pt = [x2, p1[1] + k * (p3[1] - p1[1])];
    const dx = p3[0] - p2[0];
    const dy = p2[1] - p3[1];
    const s = (target[1] - p3[1]) / dy;
    if (s < 0) return null;
    return { pts: [cue, p1, p2, p3, target], miss: p3[0] + s * dx - target[0] };
  };
  let prev: { n: number; miss: number } | null = null;
  for (let n = 0.6; n < 7; n += 0.1) {
    const q = path(n);
    if (!q) {
      prev = null;
      continue;
    }
    if (prev && prev.miss > 0 !== q.miss > 0 && Math.abs(q.miss - prev.miss) < 0.6) {
      let lo = prev.n;
      let hi = n;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        const m = path(mid);
        if (!m) break;
        if (m.miss > 0 === prev.miss > 0) lo = mid;
        else hi = mid;
      }
      return path(lo)?.pts ?? null;
    }
    prev = { n, miss: q.miss };
  }
  return null;
}

const RAILS: readonly RailId[] = ['left', 'right', 'foot', 'head'];
const length = (p: Pt[]): number =>
  p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0);
const best = (list: { pts: Pt[] | null; rails: RailId[] }[]): { pts: Pt[]; rails: RailId[] } | null =>
  (list.filter((q) => q.pts) as { pts: Pt[]; rails: RailId[] }[]).sort(
    (a, b) => length(a.pts) - length(b.pts),
  )[0] ?? null;

/** Compare a textbook system with what the engine says will really happen. */
export function runSystem(
  kind: SystemKind,
  balls: readonly BallPos[],
  targetId: number,
  shot: Shot,
  t: Table,
  p: PhysicsParams,
): SystemResult | null {
  const cb = balls.find((b) => b.id === 0);
  const ob = balls.find((b) => b.id === targetId);
  if (!cb || !ob) return null;
  const cue: Pt = [cb.x, cb.y];
  const tgt: Pt = [ob.x, ob.y];
  const pair = [cb, ob];
  if (kind === 'bank') {
    const options = t.pockets
      .flatMap((q) => {
        const g = pocketTarget(q);
        return RAILS.map((r) => ({ rails: [r], pts: mirrorPath(tgt, [g.x, g.y], [r], t), pocket: q.id }));
      })
      .filter((o) => {
        if (!o.pts) return false;
        const d = Math.atan2(o.pts[1]![1] - ob.y, o.pts[1]![0] - ob.x) - Math.atan2(ob.y - cb.y, ob.x - cb.x);
        return Math.cos(d) > 0.45;
      })
      .sort((a, b) => length(a.pts!) - length(b.pts!));
    for (const o of options) {
      const [, r1] = o.pts!;
      const s = solveAim(balls, shot, targetId, r1![0], r1![1], t, p);
      if (!s) continue;
      const sim = simulate(pair, { ...shot, aim: s.aim }, t, p, { record: true });
      const made = potted(sim, targetId, o.pocket);
      let corrected: number | null = made ? s.aim : null;
      for (let d = 0.05; corrected === null && d < 6; d += 0.05)
        for (const k of [1, -1])
          if (
            corrected === null &&
            potted(simulate(pair, { ...shot, aim: s.aim + toRad(k * d) }, t, p), targetId, o.pocket)
          )
            corrected = s.aim + toRad(k * d);
      const n = diamondAt(r1!, o.rails[0]!, t);
      return {
        kind,
        aim: s.aim,
        points: o.pts!,
        diamond: n,
        rail: o.rails[0]!,
        corrected,
        label: `Bank the ${targetId} off the ${RAIL_NAME[o.rails[0]!]} at diamond ${n.toFixed(1)}`,
        verdict: made
          ? 'At this speed the mirror line pots it.'
          : corrected === null
            ? 'At this speed no small adjustment makes this bank.'
            : `At this speed the mirror line misses. Aim ${off(corrected - s.aim)}.`,
      };
    }
    return null;
  }
  const chosen =
    kind === 'kick1'
      ? best(RAILS.map((r) => ({ rails: [r], pts: mirrorPath(cue, tgt, [r], t) })))
      : kind === 'kick2'
        ? best(
            (['left', 'right'] as const).flatMap((a) =>
              (['foot', 'head'] as const).flatMap((b) => [
                { rails: [a, b] as RailId[], pts: mirrorPath(cue, tgt, [a, b], t) },
                { rails: [b, a] as RailId[], pts: mirrorPath(cue, tgt, [b, a], t) },
              ]),
            ),
          )
        : best(
            (['left', 'right'] as const).flatMap((a) =>
              (['foot', 'head'] as const).map((b) => ({
                rails: [a, b, a === 'left' ? 'right' : 'left'] as RailId[],
                pts: cornerFive(cue, tgt, a, b, t),
              })),
            ),
          );
  if (!chosen) return null;
  const r1 = chosen.pts[1]!;
  const aim = Math.atan2(r1[1] - cb.y, r1[0] - cb.x);
  const legal = chosen.rails.length;
  /** Signed miss, metres: how far the cue ball passes from the target's centre after the right rails. */
  const hit = (a: number): { ok: boolean; cut: number } => {
    const sim = simulate(pair, { ...shot, aim: a, miscueRoll: undefined }, t, p, {
      record: true,
      until: (e) => e.type === 'ball',
    });
    const rails = sim.events.filter((e) => e.type === 'cushion' && e.ball === 0).length;
    const c = firstContact(sim, p);
    return { ok: !!c && rails === legal, cut: c ? Math.abs(c.cut) : 9 };
  };
  const plain = hit(aim);
  let corrected: number | null = null;
  let cut = 9;
  for (let d = -5; d <= 5; d += 0.1) {
    const h = hit(aim + toRad(d));
    if (h.ok && h.cut < cut) {
      cut = h.cut;
      corrected = aim + toRad(d);
    }
  }
  const n = diamondAt(r1, chosen.rails[0]!, t);
  const system = kind === 'kick3' ? 'Corner-five' : 'Mirror';
  const verdict =
    corrected === null
      ? 'At this speed and spin the simulation does not reach the ball that way.'
      : plain.ok && Math.abs(wrap(corrected - aim)) < toRad(0.35)
        ? 'The simulation agrees with the system here.'
        : `${plain.ok ? 'It still touches the ball, but a full hit needs' : 'With this speed and spin the system misses. A full hit needs'} the aim ${off(corrected - aim)}.`;
  return {
    kind,
    aim,
    points: chosen.pts,
    diamond: n,
    rail: chosen.rails[0]!,
    corrected,
    label: `${system}: hit the ${RAIL_NAME[chosen.rails[0]!]} at diamond ${n.toFixed(1)}`,
    verdict,
  };
}

const off = (r: number): string =>
  `${Math.abs(toDeg(wrap(r))).toFixed(1)}° further ${wrap(r) > 0 ? 'left' : 'right'}`;
