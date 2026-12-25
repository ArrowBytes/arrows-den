import { makeRng } from '../physics/rng';

/**
 * Renders each impact to samples. No audio API here, so tests can measure the result.
 *
 * Phenolic balls ring far above hearing. What is heard is the air pushed by two spheres that change speed within
 * a third of a millisecond, then the table and room answering. So a hit is a short pulse plus a woody body, not a
 * pair of beeps.
 */
export type Hit = 'ball' | 'tip' | 'miscue' | 'cushion' | 'pocket' | 'land' | 'floor';

const SOUND = 343;
const BALL_R = 0.028575;

/** Hertz contact time of two phenolic balls (E = 5.8 GPa) in seconds. */
export const contactTime = (speed: number): number => 3.9e-4 * Math.max(0.05, speed) ** -0.2;

class Tape {
  readonly d: Float32Array;
  private readonly rate: number;
  private readonly rng: () => number;
  constructor(rate: number, seconds: number, seed: number) {
    this.rate = rate;
    this.d = new Float32Array(Math.ceil(rate * seconds));
    this.rng = makeRng(seed);
  }

  /** Slight difference between takes, so repeated hits never sound machine-made. */
  vary(x: number, by = 0.03): number {
    return x * (1 + (this.rng() * 2 - 1) * by);
  }

  /**
   * Air pressure from a ball pushed for `contact` seconds: the push run through the exact response of a moving
   * rigid sphere, s / (s^2 + 2ls + 2l^2) with l = c / R.
   */
  sphere(at: number, contact: number, gain: number): void {
    const over = 8;
    const dt = 1 / (this.rate * over);
    const l = SOUND / BALL_R;
    const out = new Float32Array(Math.ceil((contact + 8 / l) * this.rate));
    let x = 0;
    let v = 0;
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      let sum = 0;
      for (let k = 0; k < over; k++) {
        const t = (i * over + k) * dt;
        const push = t < contact ? Math.sin((Math.PI * t) / contact) ** 1.5 : 0;
        v += (push - 2 * l * v - 2 * l * l * x) * dt;
        x += v * dt;
        sum += v;
      }
      out[i] = sum / over;
      peak = Math.max(peak, Math.abs(out[i]!));
    }
    const s = Math.round(at * this.rate);
    for (let i = 0; i < out.length && s + i < this.d.length; i++) this.d[s + i]! += (gain * out[i]!) / peak;
  }

  /** A part of the table or cue that rings briefly. `soft` is how long the blow takes to land. */
  body(at: number, freq: number, decay: number, gain: number, soft = 0.0004, drop = 1): void {
    const s = Math.round(at * this.rate);
    let phase = 0;
    for (let i = 0; s + i < this.d.length; i++) {
      const t = i / this.rate;
      const e = Math.exp(-t / decay);
      if (e < 1e-4) break;
      phase += (2 * Math.PI * freq * (drop + (1 - drop) * e)) / this.rate;
      this.d[s + i]! += gain * e * (1 - Math.exp(-t / soft)) * Math.sin(phase);
    }
  }

  /** Leather, cloth or chalk: noise with the top rolled off. */
  rub(at: number, cutoff: number, decay: number, gain: number, low = 0): void {
    const s = Math.round(at * this.rate);
    const k = 1 - Math.exp((-2 * Math.PI * cutoff) / this.rate);
    const h = 1 - Math.exp((-2 * Math.PI * low) / this.rate);
    const level = gain / Math.sqrt(k);
    let a = 0;
    let b = 0;
    let c = 0;
    for (let i = 0; s + i < this.d.length; i++) {
      const t = i / this.rate;
      const e = Math.exp(-t / decay);
      if (e < 1e-4) break;
      a += k * (this.rng() * 2 - 1 - a);
      b += k * (a - b);
      c += h * (b - c);
      this.d[s + i]! += level * e * (1 - Math.exp(-t / 0.0005)) * (b - c);
    }
  }

  /** Scale to a peak and fade the last few milliseconds to silence. */
  done(peak: number): Float32Array<ArrayBuffer> {
    const { d } = this;
    let m = 0;
    for (const x of d) m = Math.max(m, Math.abs(x));
    const fade = Math.min(d.length, Math.round(this.rate * 0.008));
    for (let i = 0; i < d.length; i++)
      d[i] = ((d[i]! * peak) / (m || 1)) * Math.min(1, (d.length - 1 - i) / fade);
    return d as Float32Array<ArrayBuffer>;
  }
}

/** Fastest speed of each kind of hit, m/s. Louder and brighter up to here. */
export const TOP: Record<Hit, number> = {
  ball: 8,
  tip: 9,
  miscue: 9,
  cushion: 6,
  pocket: 5,
  land: 2.5,
  floor: 4,
};

/** Loudness: gentle hits stay audible without a break drowning everything. */
export const loudness = (hit: Hit, speed: number): number => {
  const v = Math.min(1, Math.max(0, speed) / TOP[hit]);
  const [floor, full, power] = {
    ball: [0, 0.95, 0.62],
    tip: [0.1, 0.62, 0.8],
    miscue: [0.3, 0.4, 1],
    cushion: [0, 0.6, 0.75],
    pocket: [0.42, 0.5, 0.7],
    land: [0.05, 0.6, 0.8],
    floor: [0.4, 0.4, 1],
  }[hit] as [number, number, number];
  return floor + full * v ** power;
};

export function renderHit(hit: Hit, speed: number, rate: number, seed = 1): Float32Array<ArrayBuffer> {
  const v = Math.min(1, speed / TOP[hit]);
  switch (hit) {
    case 'ball': {
      const t = new Tape(rate, 0.09, seed);
      const c = contactTime(speed);
      // Both balls push the air, in opposite directions and a moment apart.
      t.sphere(0, c, 1);
      t.sphere(0.00012, c, -0.45);
      // Slate and rails answer: this is the "tock" under the click.
      t.body(0.0001, t.vary(880), 0.0075, 0.36 - 0.08 * v);
      t.body(0.0001, t.vary(1420), 0.0048, 0.36);
      t.body(0.0001, t.vary(2350), 0.0028, 0.3 + 0.2 * v);
      t.body(0.0002, t.vary(410), 0.01, 0.15);
      return t.done(0.9);
    }
    case 'tip': {
      // Leather gives, so the contact is several times longer than ball on ball; then the shaft speaks.
      const t = new Tape(rate, 0.14, seed);
      t.sphere(0, 0.0013 - 0.0004 * v, 0.7);
      t.body(0, t.vary(540), 0.016, 0.62, 0.0007);
      t.body(0, t.vary(1010), 0.009, 0.5, 0.0004);
      t.body(0, t.vary(215), 0.026, 0.32, 0.0012, 0.85);
      t.rub(0, 2600, 0.005, 0.18 + 0.16 * v, 300);
      return t.done(0.9);
    }
    case 'miscue': {
      const t = new Tape(rate, 0.16, seed);
      t.rub(0, 5200, 0.02, 0.8, 1400);
      t.body(0, t.vary(1750), 0.012, 0.35, 0.0005, 0.8);
      t.body(0, t.vary(620), 0.02, 0.3);
      return t.done(0.8);
    }
    case 'cushion': {
      // Rubber holds the ball for a few milliseconds: no click, a padded knock on a heavy wooden rail.
      const t = new Tape(rate, 0.24, seed);
      t.body(0, t.vary(128), 0.034, 0.9, 0.0028 - 0.0012 * v, 0.8);
      t.body(0, t.vary(245), 0.022, 0.85, 0.0016 - 0.0008 * v);
      t.body(0, t.vary(465), 0.014, 0.6 + 0.4 * v, 0.0007);
      t.rub(0, 700 + 900 * v, 0.012, 0.3 + 0.2 * v, 90);
      return t.done(0.9);
    }
    case 'pocket': {
      // "Tup": into the leather at the back, then down on to the cradle.
      const t = new Tape(rate, 0.5, seed);
      const hard = 0.35 + 0.65 * v;
      t.body(0, t.vary(172), 0.034, 1, 0.0016, 0.62);
      t.body(0, t.vary(355), 0.02, 0.75 * hard + 0.35, 0.0008, 0.85);
      t.body(0, t.vary(690), 0.01, 0.6 * hard + 0.1, 0.0005);
      t.rub(0, 900 + 700 * v, 0.014, 0.55 * hard, 120);
      const fall = t.vary(0.105 - 0.03 * v, 0.08);
      t.body(fall, t.vary(118), 0.05, 0.62, 0.0022, 0.7);
      t.body(fall, t.vary(260), 0.024, 0.36, 0.0014);
      t.body(fall, t.vary(540), 0.01, 0.14, 0.001);
      t.rub(fall, 800, 0.02, 0.22, 100);
      t.body(fall + t.vary(0.072, 0.1), t.vary(235), 0.02, 0.15, 0.0015);
      return t.done(0.95);
    }
    case 'land': {
      const t = new Tape(rate, 0.2, seed);
      t.body(0, t.vary(150), 0.026, 0.9, 0.0012, 0.75);
      t.body(0, t.vary(420), 0.012, 0.45, 0.0007);
      t.body(0, t.vary(980), 0.005, 0.2);
      t.rub(0, 1100, 0.012, 0.3, 100);
      return t.done(0.9);
    }
    case 'floor': {
      // Off the table: a few shrinking bounces on floorboards.
      const t = new Tape(rate, 1.1, seed);
      let at = 0;
      for (let k = 0; k < 5; k++) {
        const g = 0.62 ** k;
        t.body(at, t.vary(190), 0.035, g, 0.0008, 0.8);
        t.body(at, t.vary(560), 0.014, 0.6 * g);
        t.body(at, t.vary(1250), 0.006, 0.3 * g);
        at += 0.34 * 0.68 ** k;
      }
      return t.done(0.9);
    }
  }
}

/** A small panelled room: a few distinct early reflections, then a short dark tail. One side per seed. */
export function renderRoom(rate: number, seed: number): Float32Array<ArrayBuffer> {
  const d = new Float32Array(Math.ceil(rate * 0.55));
  const rng = makeRng(seed);
  for (let k = 0; k < 9; k++) {
    const t = 0.006 + 0.04 * rng();
    d[Math.round(t * rate)]! += (rng() < 0.5 ? -1 : 1) * 0.55 * Math.exp(-t / 0.03);
  }
  let a = 0;
  for (let i = Math.round(rate * 0.012); i < d.length; i++) {
    const t = i / rate;
    // Curtains and upholstery take the top away first.
    const k = 1 - Math.exp((-2 * Math.PI * (900 + 4200 * Math.exp(-t / 0.07))) / rate);
    a += k * (rng() * 2 - 1 - a);
    d[i]! += 0.13 * a * Math.exp(-t / 0.085);
  }
  return d;
}
