import {
  gaussian,
  simulate,
  type BallPos,
  type PhysicsParams,
  type Rng,
  type Shot,
  type Table,
} from '../physics';

/**
 * One-sigma execution error: aim in degrees, relative speed, tip placement in ball radii. Set so that a straight
 * shot with the cue ball 1 m and the pocket 0.7 m from the object ball, which forgives about 0.18 degrees either
 * way here, goes in roughly 35, 65, 85 and 98 per cent of the time.
 */
export const SKILLS = {
  beginner: { label: 'Beginner', aim: 0.32, speed: 0.16, tip: 0.05 },
  intermediate: { label: 'Intermediate', aim: 0.16, speed: 0.1, tip: 0.026 },
  advanced: { label: 'Advanced', aim: 0.1, speed: 0.06, tip: 0.016 },
  pro: { label: 'Professional', aim: 0.06, speed: 0.035, tip: 0.01 },
} as const;
export type Skill = keyof typeof SKILLS;

export function withError(shot: Shot, skill: Skill, rng: Rng): Shot {
  const k = SKILLS[skill];
  return {
    ...shot,
    aim: shot.aim + (gaussian(rng) * k.aim * Math.PI) / 180,
    speed: Math.max(0.1, shot.speed * (1 + gaussian(rng) * k.speed)),
    a: shot.a + gaussian(rng) * k.tip,
    b: shot.b + gaussian(rng) * k.tip,
    miscueRoll: rng(),
  };
}

export interface Landing {
  x: number;
  y: number;
  /** Ellipse half-axes covering about two thirds of attempts, metres. */
  rx: number;
  ry: number;
  rot: number;
  scratch: number;
}

/** Where the cue ball is likely to finish for a player of this level. */
export function landingArea(
  balls: readonly BallPos[],
  shot: Shot,
  skill: Skill,
  table: Table,
  p: PhysicsParams,
  rng: Rng,
  n = 70,
): Landing | null {
  const pts: [number, number][] = [];
  let scratch = 0;
  for (let i = 0; i < n; i++) {
    const c = simulate(balls, withError(shot, skill, rng), table, p).balls.find((b) => b.id === 0)!;
    if (c.s !== 0) scratch++;
    else pts.push([c.x, c.y]);
  }
  if (pts.length < 5) return null;
  // Median centre so a few wild misses do not drag the area away.
  const med = (k: 0 | 1): number => pts.map((q) => q[k]).sort((a, b) => a - b)[pts.length >> 1]!;
  const x = med(0);
  const y = med(1);
  const near = pts
    .map(([a, b]) => [a - x, b - y] as const)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    .slice(0, Math.ceil(pts.length * 0.8));
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const [a, b] of near) {
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }
  const m = near.length;
  const tr = (xx + yy) / m;
  const d = Math.sqrt(((xx - yy) / m) ** 2 + 4 * (xy / m) ** 2);
  return {
    x,
    y,
    rx: 1.7 * Math.sqrt((tr + d) / 2),
    ry: 1.7 * Math.sqrt(Math.max(0, (tr - d) / 2)),
    rot: 0.5 * Math.atan2(2 * xy, xx - yy),
    scratch: scratch / n,
  };
}
