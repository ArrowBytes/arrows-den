import {
  cueSpeedFor,
  makeRng,
  minElevation,
  simulate,
  type BallPos,
  type CueKind,
  type PhysicsParams,
  type RailId,
  type ShaftKind,
  type Shot,
  type SimResult,
  type Table,
} from '../physics';
import { extractFacts, groupOf } from '../rules';
import {
  firstContact,
  ghostAim,
  pathClear,
  pocketTarget,
  potted,
  solveAim,
  toRad,
  type FirstContact,
} from './aim';
import { mirrorPath } from './diamonds';
import { positionQuality, quickPot } from './position';
import { withError, type Skill } from './skill';

export type ShotKind = 'pot' | 'combination' | 'bank' | 'kick' | 'jump' | 'safety' | 'break';

export interface CoachRequest {
  balls: BallPos[];
  mode: 'nine' | 'eight' | 'practice';
  /** Balls that may be hit first. */
  targets: number[];
  /** What the opponent may hit first if the turn passes with nothing pocketed. */
  opponent: number[];
  breaking: boolean;
  place: 'none' | 'table' | 'kitchen';
  canPushOut: boolean;
  skill: Skill;
  shaft: ShaftKind;
}

export interface CoachInput {
  aim: number;
  a: number;
  b: number;
  elevation: number;
  /** Cue-ball speed for a centre hit, m/s, as on the power control. */
  speed: number;
  cue: CueKind;
}

export interface CoachShot {
  kind: ShotKind;
  input: CoachInput;
  /** Cue-ball position to use, when the ball is in hand. */
  place: { x: number; y: number } | null;
  ball: number;
  /** The ball meant to drop: differs from `ball` in combinations. */
  pots: number | null;
  pocket: number | null;
  rails: RailId[];
  contact: FirstContact | null;
  /** Aim correction for throw, squirt and swerve against the plain ghost-ball line, radians. */
  correction: number;
  /** Shares of simulated attempts at the player's level. */
  chance: number;
  scratch: number;
  foul: number;
  scratchPocket: number | null;
  /** +1 when scratches come from hitting harder than planned, -1 softer, 0 neither. */
  scratchSpeed: number;
  /** Average quality of the next shot after success, 0-1. */
  next: number;
  nextBall: number | null;
  /** Average chance the opponent is left with after a miss or safety. */
  leaves: number;
  value: number;
  sim: SimResult;
  wins: boolean;
}

export interface Advice {
  shots: CoachShot[];
  /** Attempts simulated, for the curious. */
  tried: number;
  pushOut: boolean;
}

interface Plan {
  kind: ShotKind;
  input: CoachInput;
  place: { x: number; y: number } | null;
  ball: number;
  pots: number | null;
  pocket: number | null;
  rails: RailId[];
  correction: number;
  rough: number;
}

export interface Hooks {
  progress?: (f: number) => void;
}

const SPEEDS = [1, 1.4, 1.9, 2.5, 3.3, 4.4];
const HEIGHTS = [0, -0.3, 0.28, -0.15, 0.14];

/** Balls left to play after `made` drop. */
export function nextTargets(
  q: Pick<CoachRequest, 'mode' | 'targets'>,
  balls: readonly BallPos[],
  made: number | null,
): number[] {
  const left = balls.map((b) => b.id).filter((id) => id !== 0);
  if (q.mode === 'nine') return left.length ? [Math.min(...left)] : [];
  if (q.mode === 'practice') return left;
  const g = groupOf(made ?? q.targets.find((t) => t !== 8) ?? 8);
  const mine = left.filter((id) => g && groupOf(id) === g);
  return mine.length ? mine : left.filter((id) => id === 8);
}

const wins = (q: CoachRequest, ball: number | null): boolean =>
  ball !== null && ((q.mode === 'nine' && ball === 9) || (q.mode === 'eight' && ball === 8));

/**
 * Enumerate what the rules allow, solve each aim on the real engine, then replay the promising ones with the
 * player's own scatter. Every number the coach quotes comes from those simulated attempts.
 */
export function advise(q: CoachRequest, t: Table, p: PhysicsParams, hooks: Hooks = {}): Advice {
  const rng = makeRng(90210);
  let tried = 0;
  const cue0 = q.balls.find((b) => b.id === 0)!;
  const objects = q.balls.filter((b) => b.id !== 0);
  const legal = q.targets.filter(
    (id) => q.place !== 'kitchen' || (objects.find((b) => b.id === id)?.x ?? -9) > t.headX,
  );
  const layout = (pl: Plan['place']): BallPos[] => (pl ? [{ id: 0, ...pl }, ...objects] : q.balls);
  const toShot = (i: CoachInput): Shot => ({
    aim: i.aim,
    a: i.a,
    b: i.b,
    elevation: i.elevation,
    speed: cueSpeedFor(i.speed, i.cue, p),
    cue: i.cue,
    shaft: q.shaft,
  });
  const lift = (c: { x: number; y: number }, i: CoachInput): number =>
    Math.max(i.elevation, minElevation(c.x, c.y, i, t, p, objects).min);
  const play = (balls: readonly BallPos[], s: Shot): SimResult => {
    tried++;
    return simulate(balls, s, t, p);
  };

  if (q.breaking) {
    const head = objects.reduce((a, b) => (b.x < a.x ? b : a));
    const speed = { beginner: 7, intermediate: 8, advanced: 9, pro: 10 }[q.skill];
    const aim = Math.atan2(head.y - cue0.y, head.x - cue0.x);
    const input: CoachInput = { aim, a: 0, b: 0, elevation: 0, speed, cue: 'break' };
    input.elevation = lift(cue0, input);
    const plan: Plan = {
      kind: 'break',
      input,
      place: null,
      ball: head.id,
      pots: null,
      pocket: null,
      rails: [],
      correction: 0,
      rough: 1,
    };
    const n = 60;
    let made = 0;
    let scratch = 0;
    for (let i = 0; i < n; i++) {
      const r = play(q.balls, withError(toShot(input), q.skill, rng));
      if (r.events.some((e) => e.type === 'pocket' && e.ball !== 0)) made++;
      if (r.balls.find((b) => b.id === 0)!.s !== 0) scratch++;
      hooks.progress?.(i / n);
    }
    const sim = simulate(q.balls, toShot(input), t, p, { record: true });
    return {
      tried,
      pushOut: false,
      shots: [
        {
          ...plan,
          contact: firstContact(sim, p),
          chance: made / n,
          scratch: scratch / n,
          foul: scratch / n,
          scratchPocket: null,
          scratchSpeed: 0,
          next: 0,
          nextBall: null,
          leaves: 0,
          value: 1,
          sim,
          wins: false,
        },
      ],
    };
  }

  // ---- candidate plans ---------------------------------------------------------------------------
  const plans: Plan[] = [];
  /** Nominal check without error: does the plan do what it says, and where does it leave things? */
  const consider = (pl: Omit<Plan, 'rough'>, ease: number): void => {
    const balls = layout(pl.place);
    const r = play(balls, toShot(pl.input));
    const f = extractFacts(balls, r, t, p);
    if (
      f.scratch ||
      f.cueOff ||
      f.off.length ||
      f.firstHit === null ||
      !legal.includes(f.firstHit) ||
      !f.railAfterContact
    )
      return;
    if (pl.pots !== null && !potted(r, pl.pots, pl.pocket)) return;
    const rest = r.balls.filter((b) => b.s === 0);
    if (q.mode === 'eight' && !rest.some((b) => b.id === 8) && pl.pots !== 8) return;
    if (pl.pots === null) {
      const o = positionQuality(
        rest,
        q.mode === 'nine' ? nextTargets(q, rest, null) : q.opponent,
        t,
        p,
        q.skill,
      );
      plans.push({ ...pl, rough: 0.5 * (1 - o.score) * ease });
      return;
    }
    const nx = wins(q, pl.pots)
      ? 1
      : positionQuality(rest, nextTargets(q, rest, pl.pots), t, p, q.skill).score;
    plans.push({ ...pl, rough: ease * (0.5 + 0.5 * nx) });
  };

  const potGrid = (
    ball: number,
    pocket: number,
    place: Plan['place'],
    chance: number,
    wide: boolean,
  ): void => {
    const balls = layout(place);
    const c = balls.find((b) => b.id === 0)!;
    const ob = objects.find((b) => b.id === ball)!;
    const g = pocketTarget(t.pockets[pocket]!);
    const plain = ghostAim(c, ob, g.x, g.y, p.R);
    const sides = wide && q.skill !== 'beginner' ? [0, 0.25, -0.25] : [0];
    for (const speed of SPEEDS)
      for (const b of wide ? HEIGHTS : HEIGHTS.slice(0, 3))
        for (const a of sides) {
          const i: CoachInput = { aim: plain.aim, a, b, elevation: 0, speed, cue: 'playing' };
          i.elevation = lift(c, i);
          const s = solveAim(balls, toShot(i), ball, g.x, g.y, t, p);
          if (!s) continue;
          i.aim = s.aim;
          i.elevation = lift(c, i);
          // Side, steep cues, speed and tip height off centre all cost accuracy.
          const ease =
            chance *
            (1 - 0.35 * Math.abs(a)) *
            (1 - 0.12 * Math.abs(b)) *
            (1 - 0.018 * speed) *
            (i.elevation > 0.25 ? 0.75 : 1);
          consider(
            { kind: 'pot', input: i, place, ball, pots: ball, pocket, rails: [], correction: s.correction },
            ease,
          );
        }
  };

  const direct = (c: BallPos, list: readonly number[]): { ball: number; pocket: number; s: number }[] => {
    const balls = [c, ...objects];
    const out: { ball: number; pocket: number; s: number }[] = [];
    for (const ball of list) {
      const ob = objects.find((b) => b.id === ball);
      if (!ob) continue;
      for (const k of t.pockets) {
        const s = quickPot(c, ob, k.id, t, p, q.skill);
        if (s < 0.03) continue;
        const g = pocketTarget(k);
        const h = ghostAim(c, ob, g.x, g.y, p.R);
        if (
          pathClear(balls, ob.x, ob.y, g.x, g.y, p.R, [ball]) &&
          pathClear(balls, c.x, c.y, h.gx, h.gy, p.R, [0, ball])
        )
          out.push({ ball, pocket: k.id, s });
      }
    }
    return out.sort((a, b) => b.s - a.s);
  };

  let easiest: number;
  if (q.place !== 'none') {
    // Ball in hand: choose the spot too. Work back from each pot at comfortable distances and small angles.
    const spots: { place: { x: number; y: number }; ball: number; pocket: number; s: number }[] = [];
    for (const ball of legal) {
      const ob = objects.find((b) => b.id === ball);
      if (!ob) continue;
      for (const k of t.pockets) {
        const g = pocketTarget(k);
        const line = Math.atan2(g.y - ob.y, g.x - ob.x);
        for (const cut of [0, 12, -12, 25, -25, 38, -38])
          for (const d of [0.3, 0.55, 0.9, 1.4]) {
            const h = ghostAim(cue0, ob, g.x, g.y, p.R);
            const x = h.gx - Math.cos(line - toRad(cut)) * d;
            const y = h.gy - Math.sin(line - toRad(cut)) * d;
            const m = t.reach + 0.05;
            if (Math.abs(x) > t.halfL - m || Math.abs(y) > t.halfW - m) continue;
            if (q.place === 'kitchen' && x > t.headX - 1e-4) continue;
            if (objects.some((b) => Math.hypot(b.x - x, b.y - y) < 2 * p.R + 0.004)) continue;
            const hit = direct({ id: 0, x, y }, [ball]).find((e) => e.pocket === k.id);
            if (hit) spots.push({ place: { x, y }, ball, pocket: k.id, s: hit.s });
          }
      }
    }
    spots.sort((a, b) => b.s - a.s);
    easiest = spots[0]?.s ?? 0;
    // Keep a spread of pots and angles, not ten versions of the same one.
    const kept: typeof spots = [];
    for (const s of spots) {
      if (kept.length >= 14) break;
      if (kept.filter((o) => o.ball === s.ball && o.pocket === s.pocket).length < 5) kept.push(s);
    }
    kept.forEach((s, i) => {
      potGrid(s.ball, s.pocket, s.place, s.s, false);
      hooks.progress?.((0.45 * i) / kept.length);
    });
  } else {
    const pots = direct(cue0, legal);
    easiest = pots[0]?.s ?? 0;
    pots.slice(0, 6).forEach((e, i) => {
      potGrid(e.ball, e.pocket, null, e.s, i < 3);
      hooks.progress?.((0.35 * i) / 6);
    });
  }
  const here = q.balls;

  // Combinations: the first ball drives another into a pocket.
  if (q.place === 'none') {
    const combos: { a: BallPos; b: BallPos; pocket: number; gx: number; gy: number; s: number }[] = [];
    for (const id of legal) {
      const a = objects.find((b) => b.id === id)!;
      for (const b of objects) {
        if (b.id === id || (q.mode === 'eight' && !legal.includes(b.id))) continue;
        for (const k of t.pockets) {
          const g = pocketTarget(k);
          const h = ghostAim(a, b, g.x, g.y, p.R);
          if (Math.abs(h.cut) > toRad(50)) continue;
          const reach = Math.hypot(h.gx - a.x, h.gy - a.y);
          const s = quickPot(a, b, k.id, t, p, q.skill) * Math.max(0, 1 - reach * 1.3) * 0.7;
          const g1 = ghostAim(cue0, a, h.gx, h.gy, p.R);
          if (s < 0.04 || Math.abs(g1.cut) > toRad(65)) continue;
          if (
            !pathClear(here, b.x, b.y, g.x, g.y, p.R, [b.id, id]) ||
            !pathClear(here, a.x, a.y, h.gx, h.gy, p.R, [id, b.id]) ||
            !pathClear(here, cue0.x, cue0.y, g1.gx, g1.gy, p.R, [0, id])
          )
            continue;
          combos.push({ a, b, pocket: k.id, gx: h.gx, gy: h.gy, s: s * (wins(q, b.id) ? 1.6 : 1) });
        }
      }
    }
    for (const c of combos.sort((x, y) => y.s - x.s).slice(0, 4))
      for (const speed of [1.6, 2.6, 3.8])
        for (const b of [0, -0.2]) {
          const i: CoachInput = { aim: 0, a: 0, b, elevation: 0, speed, cue: 'playing' };
          i.aim = Math.atan2(c.a.y - cue0.y, c.a.x - cue0.x);
          i.elevation = lift(cue0, i);
          const s = solveAim(here, toShot(i), c.a.id, c.gx, c.gy, t, p);
          if (!s) continue;
          i.aim = s.aim;
          // Throw between the two object balls is not in that solution, so search a little either side.
          for (const d of [0, 0.1, -0.1, 0.25, -0.25, 0.45, -0.45]) {
            const j = { ...i, aim: s.aim + toRad(d) };
            if (!potted(play(here, toShot(j)), c.b.id, c.pocket)) continue;
            consider(
              {
                kind: 'combination',
                input: j,
                place: null,
                ball: c.a.id,
                pots: c.b.id,
                pocket: c.pocket,
                rails: [],
                correction: s.correction,
              },
              c.s,
            );
            break;
          }
        }
  }
  hooks.progress?.(0.45);

  // Harder shots are only worth the search when no straightforward pot is likely.
  if (easiest < 0.62 && q.place === 'none') {
    const list = legal
      .map((id) => objects.find((b) => b.id === id)!)
      .filter(Boolean)
      .slice(0, 7);
    for (const ob of list) {
      const open = pathClear(here, cue0.x, cue0.y, ob.x, ob.y, p.R, [0, ob.id]);
      for (const k of t.pockets)
        for (const rail of ['left', 'right', 'head', 'foot'] as const) {
          if (!open) break;
          const g = pocketTarget(k);
          const m = mirrorPath([ob.x, ob.y], [g.x, g.y], [rail], t);
          if (!m) continue;
          const [, r1] = m;
          const len = Math.hypot(r1![0] - ob.x, r1![1] - ob.y) + Math.hypot(g.x - r1![0], g.y - r1![1]);
          if (len > 2.2) continue;
          if (
            !pathClear(here, ob.x, ob.y, r1![0], r1![1], p.R, [ob.id]) ||
            !pathClear(here, r1![0], r1![1], g.x, g.y, p.R, [ob.id])
          )
            continue;
          const h = ghostAim(cue0, ob, r1![0], r1![1], p.R);
          if (Math.abs(h.cut) > toRad(50)) continue;
          for (const speed of [2, 3]) {
            const i: CoachInput = { aim: h.aim, a: 0, b: 0, elevation: 0, speed, cue: 'playing' };
            i.elevation = lift(cue0, i);
            const s = solveAim(here, toShot(i), ob.id, r1![0], r1![1], t, p);
            if (!s) continue;
            for (let d = 0; d <= 3; d += 0.2) {
              const dir = [1, -1].find((e) =>
                potted(play(here, toShot({ ...i, aim: s.aim + toRad(e * d) })), ob.id, k.id),
              );
              if (!dir) continue;
              consider(
                {
                  kind: 'bank',
                  input: { ...i, aim: s.aim + toRad(dir * d) },
                  place: null,
                  ball: ob.id,
                  pots: ob.id,
                  pocket: k.id,
                  rails: [rail],
                  correction: 0,
                },
                0.35 / (1 + len),
              );
              break;
            }
          }
        }
      if (open) continue;
      // Hidden: jump over the blocker for a pot, or go round it off a rail for a legal hit.
      for (const k of t.pockets) {
        const g = pocketTarget(k);
        const h = ghostAim(cue0, ob, g.x, g.y, p.R);
        if (Math.abs(h.cut) > toRad(45) || !pathClear(here, ob.x, ob.y, g.x, g.y, p.R, [ob.id])) continue;
        for (const speed of [2.6, 3.4, 4.4])
          for (const e of [35, 45, 55]) {
            const i: CoachInput = { aim: h.aim, a: 0, b: 0, elevation: toRad(e), speed, cue: 'jump' };
            i.elevation = lift(cue0, i);
            const s = solveAim(here, toShot(i), ob.id, g.x, g.y, t, p);
            if (s)
              consider(
                {
                  kind: 'jump',
                  input: { ...i, aim: s.aim },
                  place: null,
                  ball: ob.id,
                  pots: ob.id,
                  pocket: k.id,
                  rails: [],
                  correction: s.correction,
                },
                0.3 * quickPot(cue0, ob, k.id, t, p, q.skill),
              );
          }
      }
      const R4 = ['left', 'right', 'head', 'foot'] as const;
      const routes: RailId[][] = [
        ...R4.map((r) => [r]),
        ...R4.flatMap((a) => R4.filter((b) => b !== a).map((b) => [a, b])),
      ];
      for (const rails of routes) {
        const m = mirrorPath([cue0.x, cue0.y], [ob.x, ob.y], rails, t);
        if (
          !m ||
          m.slice(1).some((v, i) => !pathClear(here, m[i]![0], m[i]![1], v[0], v[1], p.R, [0, ob.id]))
        )
          continue;
        const base = Math.atan2(m[1]![1] - cue0.y, m[1]![0] - cue0.x);
        for (const speed of [1.8, 2.8]) {
          let best: { d: number; cut: number } | null = null;
          for (let d = -4; d <= 4; d += 0.25) {
            const i: CoachInput = {
              aim: base + toRad(d),
              a: 0,
              b: 0,
              elevation: 0.03,
              speed,
              cue: 'playing',
            };
            tried++;
            const r = simulate(here, toShot(i), t, p, { record: true, until: (e) => e.type === 'ball' });
            const c = firstContact(r, p);
            if (c?.ball === ob.id && (!best || Math.abs(c.cut) < best.cut))
              best = { d, cut: Math.abs(c.cut) };
          }
          if (!best) continue;
          const i: CoachInput = {
            aim: base + toRad(best.d),
            a: 0,
            b: 0,
            elevation: 0,
            speed,
            cue: 'playing',
          };
          i.elevation = lift(cue0, i);
          consider(
            {
              kind: 'kick',
              input: i,
              place: null,
              ball: ob.id,
              pots: null,
              pocket: null,
              rails,
              correction: 0,
            },
            0.8 - 0.15 * rails.length,
          );
        }
      }
    }
  }
  hooks.progress?.(0.55);

  // Safeties: legal thin-to-full hits that leave the other player little.
  if (easiest < 0.8 && q.place === 'none' && q.mode !== 'practice') {
    for (const id of legal.slice(0, 7)) {
      const ob = objects.find((b) => b.id === id)!;
      if (!pathClear(here, cue0.x, cue0.y, ob.x, ob.y, p.R, [0, id]) && legal.length > 1) continue;
      const d = Math.hypot(ob.x - cue0.x, ob.y - cue0.y);
      const centre = Math.atan2(ob.y - cue0.y, ob.x - cue0.x);
      const wide = Math.asin(Math.min(0.999, (2 * p.R) / d));
      for (const f of [0, 0.3, -0.3, 0.55, -0.55, 0.78, -0.78, 0.92, -0.92])
        for (const speed of [0.8, 1.3, 2, 3])
          for (const b of [0, -0.3]) {
            const i: CoachInput = { aim: centre + f * wide, a: 0, b, elevation: 0, speed, cue: 'playing' };
            i.elevation = lift(cue0, i);
            consider(
              {
                kind: 'safety',
                input: i,
                place: null,
                ball: id,
                pots: null,
                pocket: null,
                rails: [],
                correction: 0,
              },
              0.95,
            );
          }
    }
  }
  hooks.progress?.(0.6);

  // ---- replay the best with realistic error ----------------------------------------------------
  plans.sort((a, b) => b.rough - a.rough);
  const short: Plan[] = [];
  const key = (o: Plan): string => `${o.kind}${o.ball}${o.pots}${o.pocket}${o.rails.join()}`;
  for (const pl of plans) {
    if (short.length >= 16) break;
    if (
      short.filter((o) => key(o) === key(pl)).length < 3 &&
      short.filter((o) => o.kind === pl.kind).length < 7
    )
      short.push(pl);
  }
  const attempts = 200;
  const scored = short.map((pl, k) => {
    hooks.progress?.(0.6 + (0.4 * k) / short.length);
    return evaluate(pl, layout(pl.place), attempts);
  });
  scored.sort((a, b) => b.value - a.value);
  // One entry per idea: the same pot at another speed is not an alternative.
  const shots: CoachShot[] = [];
  for (const s of scored)
    if (shots.length < 3 && !shots.some((o) => key(o as Plan & CoachShot) === key(s as Plan & CoachShot)))
      shots.push(s);
  hooks.progress?.(1);
  return { shots, tried, pushOut: q.canPushOut && (shots[0]?.value ?? 0) < 0.42 };

  function evaluate(pl: Plan, balls: BallPos[], n: number): CoachShot & Plan {
    let ok = 0;
    let scratch = 0;
    let foul = 0;
    let next = 0;
    let leaves = 0;
    let passed = 0;
    let value = 0;
    let fast = 0;
    const where = new Map<number, number>();
    const nominal = toShot(pl.input);
    const win = wins(q, pl.pots);
    for (let i = 0; i < n; i++) {
      const s = withError(nominal, q.skill, rng);
      if (nominal.elevation > 0.3) s.aim = nominal.aim + (s.aim - nominal.aim) * 1.5;
      const r = play(balls, s);
      const f = extractFacts(balls, r, t, p);
      const rest = r.balls.filter((b) => b.s === 0);
      const bad =
        f.scratch ||
        f.cueOff ||
        f.off.length > 0 ||
        f.firstHit === null ||
        !q.targets.includes(f.firstHit) ||
        !f.railAfterContact;
      if (f.scratch) {
        scratch++;
        fast += Math.sign(s.speed - nominal.speed);
        const e = r.events.find((v) => v.type === 'pocket' && v.ball === 0);
        if (e?.type === 'pocket') where.set(e.pocket, (where.get(e.pocket) ?? 0) + 1);
      }
      if (bad) {
        foul++;
        value += q.mode === 'practice' ? 0.1 : 0.03;
        continue;
      }
      const made =
        pl.pots !== null &&
        f.pocketed.some((e) => e.ball === pl.pots && (q.mode !== 'eight' || e.pocket === pl.pocket));
      const lucky = q.mode === 'nine' && f.pocketed.length > 0;
      if (q.mode === 'eight' && pl.pots !== 8 && f.pocketed.some((e) => e.ball === 8)) continue;
      if (made || lucky) {
        if (made) ok++;
        const nx =
          win && made ? 1 : positionQuality(rest, nextTargets(q, rest, pl.pots), t, p, q.skill).score;
        if (made) next += nx;
        value += win && made ? 1 : 0.5 + 0.5 * nx;
      } else {
        const o = positionQuality(
          rest,
          q.mode === 'nine' ? nextTargets(q, rest, null) : q.opponent,
          t,
          p,
          q.skill,
        ).score;
        leaves += o;
        passed++;
        if (pl.pots === null) ok++;
        value += q.mode === 'practice' ? 0.25 : 0.5 * (1 - o);
      }
    }
    const sim = simulate(balls, nominal, t, p, { record: true });
    const after = sim.balls.filter((b) => b.s === 0);
    const nb = win ? null : positionQuality(after, nextTargets(q, after, pl.pots), t, p, q.skill).ball;
    return {
      ...pl,
      contact: firstContact(sim, p),
      chance: ok / n,
      scratch: scratch / n,
      foul: foul / n,
      scratchPocket: [...where].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      scratchSpeed: scratch > 3 && Math.abs(fast) / scratch > 0.4 ? Math.sign(fast) : 0,
      next: ok && pl.pots !== null ? next / ok : 0,
      nextBall: nb !== null && nb > 0 ? nb : null,
      leaves: passed ? leaves / passed : 0,
      // A long shot dressed up as a pot is poor advice when a real safety is about as good.
      value: (value / n) * (pl.pots !== null && !win && q.mode !== 'practice' && ok / n < 0.25 ? 0.82 : 1),
      sim,
      wins: win,
    };
  }
}
