import { z } from './zod';
import type { BallPos, Rng, Table, PhysicsParams } from '../physics';
import { load, save } from './storage';

export const BallSchema = z.object({
  id: z.number().int().min(0).max(15),
  x: z.number().min(-1.3).max(1.3),
  y: z.number().min(-0.7).max(0.7),
});
export const LayoutSchema = z.object({ name: z.string().max(60), balls: z.array(BallSchema).min(1).max(16) });
export type Layout = z.infer<typeof LayoutSchema>;

export const loadLayouts = (): Layout[] => load('layouts', z.array(LayoutSchema).max(200), []);
export const saveLayouts = (l: Layout[]): void => save('layouts', l);

export const mirror = (balls: readonly BallPos[]): BallPos[] => balls.map((b) => ({ ...b, y: -b.y }));

/** Balls apart, inside the noses and clear of the pockets' drop edges. */
export function isLegalSpot(
  x: number,
  y: number,
  id: number,
  balls: readonly BallPos[],
  t: Table,
  p: PhysicsParams,
): boolean {
  if (Math.abs(x) > t.halfL - t.reach || Math.abs(y) > t.halfW - t.reach) return false;
  if (t.pockets.some((q) => Math.hypot(x - q.hx, y - q.hy) < q.hr + 0.002)) return false;
  if (t.cushions.some((c) => c.kind === 'arc' && Math.hypot(x - c.cx, y - c.cy) < c.r + t.reach))
    return false;
  return balls.every((b) => b.id === id || Math.hypot(b.x - x, b.y - y) >= 2 * p.R - 1e-9);
}

/** Nearest legal position to a requested one: slides around balls and along rails. */
export function nearestLegal(
  x: number,
  y: number,
  id: number,
  balls: readonly BallPos[],
  t: Table,
  p: PhysicsParams,
  maxX = Infinity,
): { x: number; y: number } | null {
  const clampX = (v: number): number =>
    Math.max(-t.halfL + t.reach, Math.min(Math.min(maxX, t.halfL - t.reach), v));
  const clampY = (v: number): number => Math.max(-t.halfW + t.reach, Math.min(t.halfW - t.reach, v));
  x = clampX(x);
  y = clampY(y);
  if (isLegalSpot(x, y, id, balls, t, p)) return { x, y };
  // Snap to touching a ball, which is also how frozen balls are set up.
  const hit = balls.find((b) => b.id !== id && Math.hypot(b.x - x, b.y - y) < 2 * p.R);
  if (hit) {
    const a = Math.atan2(y - hit.y, x - hit.x);
    const nx = clampX(hit.x + Math.cos(a) * (2 * p.R + 1e-7));
    const ny = clampY(hit.y + Math.sin(a) * (2 * p.R + 1e-7));
    if (isLegalSpot(nx, ny, id, balls, t, p)) return { x: nx, y: ny };
  }
  for (let r = 0.004; r < 0.5; r += 0.004) {
    for (let k = 0; k < 24; k++) {
      const nx = x + r * Math.cos((k * Math.PI) / 12);
      const ny = y + r * Math.sin((k * Math.PI) / 12);
      if (nx <= maxX && isLegalSpot(nx, ny, id, balls, t, p)) return { x: nx, y: ny };
    }
  }
  return null;
}

export function randomLayout(ids: readonly number[], t: Table, p: PhysicsParams, rng: Rng): BallPos[] {
  const out: BallPos[] = [];
  for (const id of ids) {
    for (let k = 0; k < 500; k++) {
      const x = (rng() * 2 - 1) * (t.halfL - 0.07);
      const y = (rng() * 2 - 1) * (t.halfW - 0.07);
      if (!isLegalSpot(x, y, id, out, t, p) || out.some((b) => Math.hypot(b.x - x, b.y - y) < 0.075))
        continue;
      out.push({ id, x, y });
      break;
    }
  }
  return out;
}

/*
 * Share links live in the URL hash: "#t=1" + groups of 7 base-36 characters per ball, holding the id and the
 * position to 0.1 mm. Nothing is sent to a server. Positions are fractions of the table so they fit any size.
 */
const N = 46655; // zzz

export function encodeLayout(balls: readonly BallPos[], t: Table): string {
  const q = (v: number, h: number): string =>
    Math.round(((v / h + 1) / 2) * N)
      .toString(36)
      .padStart(3, '0');
  return '1' + balls.map((b) => b.id.toString(36) + q(b.x, t.halfL) + q(b.y, t.halfW)).join('');
}

export function decodeLayout(code: string, t: Table): BallPos[] | null {
  if (!/^1([0-9a-f][0-9a-z]{6}){1,16}$/.test(code)) return null;
  const balls = code
    .slice(1)
    .match(/.{7}/g)!
    .map((g) => ({
      id: parseInt(g[0]!, 36),
      x: ((2 * parseInt(g.slice(1, 4), 36)) / N - 1) * t.halfL,
      y: ((2 * parseInt(g.slice(4, 7), 36)) / N - 1) * t.halfW,
    }));
  const r = z.array(BallSchema).safeParse(balls);
  if (!r.success || new Set(balls.map((b) => b.id)).size !== balls.length) return null;
  return r.data;
}

/** Undo rounding overlaps and drop anything that cannot be placed. */
export function sanitize(balls: readonly BallPos[], t: Table, p: PhysicsParams): BallPos[] {
  const out: BallPos[] = [];
  for (const b of balls) {
    const s = nearestLegal(b.x, b.y, b.id, out, t, p);
    if (s) out.push({ id: b.id, ...s });
  }
  return out;
}
