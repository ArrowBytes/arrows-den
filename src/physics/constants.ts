/**
 * Every physical constant in one typed place. SI units.
 * "WPA" = WPA Recommended Equipment Specifications.
 * "DrDave" = drdavepoolinfo.com "Pool Physics Property Constants" (typical ranges quoted).
 * "pooltool" = published default parameters of the open-source pooltool project.
 */
export const INCH = 0.0254;
export const MPH = 0.44704;
export const OUNCE = 0.028349523125;

export interface PhysicsParams {
  g: number;
  /** Ball radius. WPA 16: diameter 2 1/4 in = 57.15 mm. */
  R: number;
  /** Ball mass. WPA 16: 5.5-6 oz (156-170 g). */
  m: number;
  /** Cloth sliding friction. DrDave: 0.15-0.4, typical 0.2. */
  muSlide: number;
  /** Rolling resistance. DrDave: 0.005-0.015. */
  muRoll: number;
  /** Vertical-axis spin deceleration, rad/s^2. DrDave: 5-15. */
  spinDecel: number;
  /** Ball-ball restitution. DrDave: 0.92-0.98; pooltool 0.95. */
  eBall: number;
  /** Ball-ball friction mu(v) = a + b exp(-c v). Alciatore's fit to Marlow's data (TP A.14). */
  muBallA: number;
  muBallB: number;
  muBallC: number;
  /** Ball-slate restitution. DrDave: 0.5-0.7; pooltool 0.5. */
  eSlate: number;
  /** Rebounds slower than this are absorbed by the cloth nap. Modelling choice; hop < 0.75 mm. */
  hopMin: number;
  /**
   * Cushion restitution (energy form, Mathavan 2010). The paper fitted 0.98 for snooker; pooltool uses 0.85.
   * 0.95 is calibrated to WPA 8 (a firm stroke must run 4-4.5 table lengths); see docs/PHYSICS.md.
   */
  eCushion: number;
  /** Ball-cushion friction. Mathavan (2010) fitted 0.14; pooltool 0.2. */
  muCushion: number;
}

export const DEFAULT_PARAMS: Readonly<PhysicsParams> = Object.freeze({
  g: 9.81,
  R: 0.05715 / 2,
  m: 0.17,
  muSlide: 0.2,
  muRoll: 0.01,
  spinDecel: 10,
  eBall: 0.95,
  muBallA: 0.00995,
  muBallB: 0.108,
  muBallC: 1.088,
  eSlate: 0.5,
  hopMin: 0.12,
  eCushion: 0.95,
  muCushion: 0.14,
});

/** Cushion nose height as a fraction of ball diameter. WPA 7: 63.5% (+-1%). */
export const NOSE_HEIGHT_RATIO = 0.635;

export type CueKind = 'playing' | 'break' | 'jump';
export type ShaftKind = 'standard' | 'low-deflection';

export interface CueSpec {
  name: string;
  mass: number;
  /** Tip-ball restitution. DrDave: leather 0.71-0.75, phenolic 0.81-0.87. */
  eTip: number;
  length: number;
  tipRadius: number;
  buttRadius: number;
}

export const CUES: Readonly<Record<CueKind, CueSpec>> = Object.freeze({
  playing: {
    name: 'Playing cue',
    mass: 19 * OUNCE,
    eTip: 0.73,
    length: 1.47,
    tipRadius: 0.0064,
    buttRadius: 0.0147,
  },
  break: {
    name: 'Break cue',
    mass: 19 * OUNCE,
    eTip: 0.84,
    length: 1.47,
    tipRadius: 0.0066,
    buttRadius: 0.0147,
  },
  jump: {
    name: 'Jump cue',
    mass: 9 * OUNCE,
    eTip: 0.84,
    length: 1.04,
    tipRadius: 0.0068,
    buttRadius: 0.0147,
  },
});

/**
 * Ball mass / effective cue end mass. Chosen so maximum english (0.5R) squirts about 2.2 degrees on a
 * standard shaft and 1.2 degrees on a low-deflection shaft, the middle of commonly published ranges.
 */
export const END_MASS_RATIO: Readonly<Record<ShaftKind, number>> = Object.freeze({
  standard: 25,
  'low-deflection': 48,
});

/** Tip slip begins near atan(mu_tip = 0.6): sin(31 deg) = 0.51 R (DrDave tip friction 0.6). */
export const MISCUE_START = 0.5;
export const MISCUE_CERTAIN = 0.62;
/** One "tip" of offset in the cue-ball diagram: a quarter of the ball radius (about 7 mm). */
export const TIP_UNIT = 0.25;

export type TableSize = '9ft' | '8ft' | '7ft';
/** Playing area between cushion noses. WPA 5 for 9- and 8-ft; 7-ft bar box is the common 78 x 39 in. */
export const TABLE_SIZES: Readonly<Record<TableSize, { length: number; width: number }>> = Object.freeze({
  '9ft': { length: 2.54, width: 1.27 },
  '8ft': { length: 2.3368, width: 1.1684 },
  '7ft': { length: 1.9812, width: 0.9906 },
});

export type PocketPreset = 'forgiving' | 'standard' | 'tight';
/** Mouth widths lip to lip. WPA 9: corner 4.5-4.625 in, side 5-5.125 in ("standard"). */
export const POCKET_PRESETS: Readonly<Record<PocketPreset, { corner: number; side: number }>> = Object.freeze(
  {
    forgiving: { corner: 4.95 * INCH, side: 5.45 * INCH },
    standard: { corner: 4.5625 * INCH, side: 5.0625 * INCH },
    tight: { corner: 4.25 * INCH, side: 4.8 * INCH },
  },
);

export const POCKET_SHAPE = Object.freeze({
  /** WPA 9: 142 +-1 degrees corner, 104 +-1 degrees side. */
  cornerCut: (142 * Math.PI) / 180,
  sideCut: (104 * Math.PI) / 180,
  /** WPA 9: corner shelf 1-2.25 in, side shelf 0-0.375 in. */
  cornerShelf: 1.5 * INCH,
  sideShelf: 0.2 * INCH,
  /** Hole radii and point rounding follow pooltool's measured pocket table. */
  cornerHole: 0.062,
  sideHole: 0.0645,
  cornerPoint: 0.0209,
  sidePoint: 0.0079,
});

/** Rail width beyond the nose, cushion included. WPA 6: 4-7.5 in. */
export const RAIL_WIDTH = 0.165;
/** Diamond centres sit 3 11/16 in behind the nose. WPA 6. */
export const DIAMOND_SETBACK = 0.0936625;

/** Speed labels by cue-ball speed, in mph (DrDave's typical shot speeds, rounded). */
export const SPEED_LABELS: readonly { max: number; label: string }[] = [
  { max: 1.2, label: 'touch' },
  { max: 3, label: 'lag' },
  { max: 5, label: 'soft' },
  { max: 8, label: 'medium' },
  { max: 13, label: 'firm' },
  { max: 18, label: 'power' },
  { max: Infinity, label: 'break' },
];
export const speedLabel = (mph: number): string => SPEED_LABELS.find((s) => mph <= s.max)!.label;
