import type { Setup, Spot } from './types';

/** Where a ball should head for each pocket, in diamonds. */
const TARGET: readonly (readonly [number, number])[] = [
  [-3.9, -1.9],
  [0, -2.02],
  [3.9, -1.9],
  [-3.9, 1.9],
  [0, 2.02],
  [3.9, 1.9],
];
const BALL = 0.18;
const rad = (d: number): number => (d * Math.PI) / 180;

/**
 * Place an object ball `ob` diamonds from a pocket and the cue ball `cue` diamonds from contact.
 * `dir` is the object ball's travel direction in degrees (0 toward the foot, 90 toward the left rail);
 * `cut` is the cut angle, positive when the object ball goes left of the cue ball's line.
 */
export function line(id: number, pocket: number, dir: number, ob: number, cue: number, cut = 0): Spot[] {
  const [px, py] = TARGET[pocket]!;
  const x = px - Math.cos(rad(dir)) * ob;
  const y = py - Math.sin(rad(dir)) * ob;
  const gx = x - Math.cos(rad(dir)) * BALL;
  const gy = y - Math.sin(rad(dir)) * BALL;
  return [
    [0, gx - Math.cos(rad(dir - cut)) * cue, gy - Math.sin(rad(dir - cut)) * cue],
    [id, x, y],
  ];
}

export const pot = (
  balls: readonly Spot[],
  ball: number,
  pocket: number,
  speed: number,
  more: Partial<Setup['ideal']> = {},
  say = `Pot the ${ball}.`,
): Setup => ({
  balls,
  goal: { say, pot: { ball, pocket } },
  ideal: { speed, ...more },
});
