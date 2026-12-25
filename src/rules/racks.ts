import { makeRng, type BallPos, type PhysicsParams, type Rng, type Table } from '../physics';

export type RackStyle = 'one-on-spot' | 'nine-on-spot';

/** Largest seeded displacement of a racked ball. Tight template racks sit around a tenth of a millimetre. */
const JITTER = 6e-5;

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function place(rows: number[][], x0: number, p: PhysicsParams, rng: Rng): BallPos[] {
  const D = 2 * p.R + 2.2 * JITTER;
  return rows.flatMap((row, r) =>
    row.map((id, c) => {
      const ang = rng() * 2 * Math.PI;
      const d = rng() * JITTER;
      return {
        id,
        x: x0 + (r * D * Math.sqrt(3)) / 2 + d * Math.cos(ang),
        y: ((row.length - 1) / 2 - c) * D + d * Math.sin(ang),
      };
    }),
  );
}

export function nineBallRack(t: Table, p: PhysicsParams, seed: number, style: RackStyle): BallPos[] {
  const rng = makeRng(seed);
  const o = shuffle([2, 3, 4, 5, 6, 7, 8], rng);
  const rows = [[1], [o[0]!, o[1]!], [o[2]!, 9, o[3]!], [o[4]!, o[5]!], [o[6]!]];
  const x0 = style === 'one-on-spot' ? t.footX : t.footX - 2 * p.R * Math.sqrt(3);
  return place(rows, x0, p, rng);
}

export function eightBallRack(t: Table, p: PhysicsParams, seed: number): BallPos[] {
  const rng = makeRng(seed);
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], rng);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rng);
  const corners = shuffle([solids.pop()!, stripes.pop()!], rng);
  const o = shuffle([...solids, ...stripes], rng);
  const rows = [
    [o[0]!],
    [o[1]!, o[2]!],
    [o[3]!, 8, o[4]!],
    [o[5]!, o[6]!, o[7]!, o[8]!],
    [corners[0]!, o[9]!, o[10]!, o[11]!, corners[1]!],
  ];
  return place(rows, t.footX, p, rng);
}

/** WPA 1.5: on the long string, at or below the foot spot, as close to the spot as possible. */
export function spotBall(id: number, balls: readonly BallPos[], t: Table, p: PhysicsParams): BallPos {
  const D = 2 * p.R;
  const need = (b: BallPos): number => D + (b.id === 0 ? 1e-3 : 1e-6);
  const search = (dir: 1 | -1): number | null => {
    let x = t.footX;
    for (let k = 0; k < 40; k++) {
      const hit = balls.find((b) => Math.hypot(b.x - x, b.y) < need(b) - 1e-9);
      if (!hit) return x;
      x = hit.x + dir * Math.sqrt(Math.max(0, need(hit) ** 2 - hit.y ** 2));
      if (Math.abs(x) > t.halfL - t.reach) return null;
    }
    return null;
  };
  return { id, x: search(1) ?? search(-1) ?? 0, y: 0 };
}
