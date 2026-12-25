/**
 * Robust real-root isolation for polynomials up to degree 4 on [0, T].
 *
 * Rather than an algebraic quartic formula, which loses precision for near-double roots (grazing contacts),
 * the roots of each derivative bracket the monotone pieces of the one below it. Within a monotone bracket a
 * safeguarded Newton iteration converges to machine precision, so no crossing can be skipped.
 */
const crit3: number[] = [];
const crit2: number[] = [];

function refine(
  c0: number,
  c1: number,
  c2: number,
  c3: number,
  c4: number,
  lo: number,
  hi: number,
  falling: boolean,
): number {
  let t = 0.5 * (lo + hi);
  for (let i = 0; i < 80; i++) {
    const f = c0 + t * (c1 + t * (c2 + t * (c3 + t * c4)));
    if (f > 0 === falling) lo = t;
    else hi = t;
    if (hi - lo <= 1e-15 * (1 + hi)) break;
    const d = c1 + t * (2 * c2 + t * (3 * c3 + t * 4 * c4));
    let n = d !== 0 ? t - f / d : NaN;
    if (!(n > lo && n < hi)) n = 0.5 * (lo + hi);
    else if (Math.abs(n - t) < 1e-16 * (1 + t)) {
      t = n;
      break;
    }
    t = n;
  }
  return falling ? Math.min(t, hi) : t;
}

/** Roots of a quadratic a + b t + c t^2 strictly inside (0, T), ascending, appended to out. */
function quadRoots(a: number, b: number, c: number, T: number, out: number[]): void {
  if (Math.abs(c) < 1e-300) {
    if (b !== 0) {
      const t = -a / b;
      if (t > 0 && t < T) out.push(t);
    }
    return;
  }
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return;
  const q = -0.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(disc));
  let t1 = q / c;
  let t2 = q !== 0 ? a / q : t1;
  if (t1 > t2) [t1, t2] = [t2, t1];
  if (t1 > 0 && t1 < T) out.push(t1);
  if (t2 > 0 && t2 < T && t2 !== t1) out.push(t2);
}

/**
 * All times in (0, T] where the polynomial passes from positive to non-positive, ascending.
 * `out` is cleared and reused to avoid allocation.
 */
export function downCrossings(
  c0: number,
  c1: number,
  c2: number,
  c3: number,
  c4: number,
  T: number,
  out: number[],
): number[] {
  out.length = 0;
  crit3.length = 0;
  if (c3 === 0 && c4 === 0) {
    quadRoots(c1, 2 * c2, 0, T, crit3);
  } else {
    crit2.length = 0;
    quadRoots(2 * c2, 6 * c3, 12 * c4, T, crit2);
    // Monotone pieces of the derivative.
    let a = 0;
    let fa = c1;
    for (let i = 0; i <= crit2.length; i++) {
      const b = i < crit2.length ? crit2[i]! : T;
      const fb = c1 + b * (2 * c2 + b * (3 * c3 + b * 4 * c4));
      if (fa > 0 !== fb > 0) crit3.push(refine(c1, 2 * c2, 3 * c3, 4 * c4, 0, a, b, fa > 0));
      a = b;
      fa = fb;
    }
  }
  let a = 0;
  let fa = c0;
  for (let i = 0; i <= crit3.length; i++) {
    const b = i < crit3.length ? crit3[i]! : T;
    const fb = c0 + b * (c1 + b * (c2 + b * (c3 + b * c4)));
    if (fa > 0 && fb <= 0) out.push(refine(c0, c1, c2, c3, c4, a, b, true));
    a = b;
    fa = fb;
  }
  return out;
}
