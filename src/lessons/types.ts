import type { CueKind } from '../physics';
import type { AidKey } from '../state/settings';

/**
 * Lessons and drills are plain data. Positions are in diamonds from the centre of the table: x runs from -4 (head)
 * to 4 (foot), y from -2 (right) to 2 (left), so the same layout fits every table size.
 */
export type Spot = readonly [id: number, x: number, y: number];

/** A circle (r) or rectangle (half-sizes w and h) on the cloth, in diamonds. */
export interface Area {
  x: number;
  y: number;
  r?: number;
  w?: number;
  h?: number;
}

export interface Goal {
  /** Short instruction shown to the player. */
  say: string;
  /** Pocket this ball, optionally in one particular pocket. */
  pot?: { ball: number; pocket?: number };
  /** First ball the cue ball must touch. */
  hit?: number;
  /** Balls the cue ball must not touch. */
  avoid?: readonly number[];
  cueIn?: Area;
  /** Longest cue-ball travel after contact, diamonds. */
  stop?: number;
  /** Cue-ball rails before the first ball: least and most. */
  rails?: readonly [number, number];
  /** Rail or pocket after contact, as the rules demand. */
  legal?: boolean;
  /** The next player's best chance must be below this. */
  leave?: number;
  /** Fewest object balls driven to a rail. */
  spread?: number;
  /** Object balls to pocket at least, whichever they are. */
  made?: number;
  /** The cue ball must fly over a ball. */
  jump?: boolean;
  /** Score by distance from the middle of `cueIn`: ten at the centre, zero at the edge. */
  near?: boolean;
  /** Keep shooting until the table is clear: lowest ball first, any order, or a group and then the 8. */
  run?: 'rotation' | 'any' | 'eight';
}

export interface Play {
  speed: number;
  a?: number;
  b?: number;
  elevation?: number;
  cue?: CueKind;
}

export interface Setup {
  balls: readonly Spot[];
  goal: Goal;
  /** How a good player would hit it. The aim is always solved by the engine. */
  ideal: Play;
  /** Aim search centre in degrees, when the first solution found would not be the one meant. */
  near?: number;
  /** Extra line shown with this shot. */
  tip?: string;
}
export interface Question {
  ask: string;
  options: readonly string[];
  answer: number;
  why: string;
}

export interface Lesson {
  id: string;
  title: string;
  /** Short paragraphs. */
  text: readonly string[];
  figure?: FigureId;
  demo: Setup;
  guided: Setup;
  tests: readonly (Setup | Question)[];
  /** Correct attempts needed. */
  pass: number;
  /** Guides to show in the guided attempt on top of the full set. */
  aids?: readonly AidKey[];
}
export type FigureId =
  | 'controls'
  | 'stance'
  | 'ghost'
  | 'fractions'
  | 'speed'
  | 'tips'
  | 'tangent'
  | 'throw'
  | 'squirt'
  | 'rail'
  | 'angles'
  | 'diamonds'
  | 'jump'
  | 'masse'
  | 'break';

export const isQuestion = (q: Setup | Question): q is Question => 'ask' in q;

export interface DrillLevel {
  name: string;
  setups: readonly Setup[];
}
export interface Drill {
  id: string;
  title: string;
  goal: string;
  scoring: string;
  levels: readonly DrillLevel[];
}
