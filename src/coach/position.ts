import type { BallPos, PhysicsParams, Table } from '../physics';
import { ghostAim, pathClear, pocketTarget, toRad } from './aim';
import { SKILLS, type Skill } from './skill';

const erf = (x: number): number => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x >= 0 ? y : -y;
};

/**
 * Quick geometric pot chance, used to rank candidates and judge position before spending simulations.
 * Aim error grows into object-ball error by distance / (2R cos(cut)); the pocket forgives a set angle.
 */
export function quickPot(
  cue: BallPos,
  ob: BallPos,
  pocket: number,
  t: Table,
  p: PhysicsParams,
  skill: Skill,
): number {
  const q = t.pockets[pocket]!;
  const g = pocketTarget(q);
  const h = ghostAim(cue, ob, g.x, g.y, p.R);
  const cut = Math.abs(h.cut);
  if (cut > toRad(78)) return 0;
  const dOb = Math.hypot(g.x - ob.x, g.y - ob.y);
  const dCb = Math.max(0.03, Math.hypot(h.gx - cue.x, h.gy - cue.y));
  // Room either side of the ball in the mouth, shrinking as the approach leaves the pocket's axis.
  const into = ((g.x - ob.x) * q.ax + (g.y - ob.y) * q.ay) / Math.max(dOb, 1e-6);
  const room = q.halfMouth * (q.kind === 'corner' ? 0.55 + 0.45 * into : into) - p.R * 0.72;
  if (room <= 0) return 0;
  const tolerance = room / Math.max(dOb, 0.04);
  const slope = dCb / (2 * p.R * Math.cos(cut));
  // Tip error matters twice: squirt turns the cue ball (about 4 degrees per ball radius) and spin throws the object
  // ball (about 33 degrees per radius near centre). Both constants are fitted to the engine.
  const { aim, tip } = SKILLS[skill];
  const sigma = toRad(Math.hypot(slope * Math.hypot(aim, 4 * tip), 33 * tip, 0.2));
  return erf(tolerance / (Math.SQRT2 * sigma));
}

/** Best pot available from this cue-ball position on any of the given balls, 0 to 1. */
export function positionQuality(
  balls: readonly BallPos[],
  targets: readonly number[],
  t: Table,
  p: PhysicsParams,
  skill: Skill,
): { score: number; ball: number; pocket: number } {
  const cue = balls.find((b) => b.id === 0);
  let best = { score: 0, ball: -1, pocket: -1 };
  if (!cue) return best;
  for (const id of targets) {
    const ob = balls.find((b) => b.id === id);
    if (!ob) continue;
    for (const q of t.pockets) {
      const s = quickPot(cue, ob, q.id, t, p, skill);
      if (s <= best.score) continue;
      const g = pocketTarget(q);
      const h = ghostAim(cue, ob, g.x, g.y, p.R);
      if (
        !pathClear(balls, ob.x, ob.y, g.x, g.y, p.R, [id]) ||
        !pathClear(balls, cue.x, cue.y, h.gx, h.gy, p.R, [0, id])
      )
        continue;
      best = { score: s, ball: id, pocket: q.id };
    }
  }
  return best;
}
