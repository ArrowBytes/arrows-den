import type { ShotFacts } from './facts';

export type BallInHand = 'none' | 'table' | 'kitchen';

export interface Foul {
  code: string;
  /** One plain sentence. */
  text: string;
}

export interface Decision {
  /** Who chooses. */
  player: number;
  prompt: string;
  options: { id: string; label: string }[];
}

export type RackAction = 'none' | 'rerack';

export interface Outcome<T> {
  state: T;
  /** Balls to put back on the spot. */
  spot: number[];
  action: RackAction;
  foul: Foul | null;
  /** Short report of what the shot did under the rules. */
  message: string;
}

export const FOULS = {
  scratch: { code: 'scratch', text: 'Foul: the cue ball went into a pocket.' },
  cueOff: { code: 'cue-off', text: 'Foul: the cue ball left the table.' },
  objectOff: (n: number): Foul => ({ code: 'object-off', text: `Foul: the ${n} was driven off the table.` }),
  noHit: { code: 'no-hit', text: 'Foul: the cue ball did not touch any object ball.' },
  noRail: { code: 'no-rail', text: 'Foul: after contact, no ball was pocketed and no ball reached a rail.' },
  doubleHit: {
    code: 'double-hit',
    text: 'Foul: the balls were so close that the tip hit the cue ball twice.',
  },
  scoop: {
    code: 'scoop',
    text: 'Foul: the cue ball was scooped up from below; a legal jump is struck downward.',
  },
  wrongBall: (want: string, got: number): Foul => ({
    code: 'wrong-ball',
    text: `Foul: the cue ball had to hit ${want} first, but it hit the ${got}.`,
  }),
  kitchen: {
    code: 'kitchen',
    text: 'Foul: from behind the head string, the cue ball must cross it before hitting a ball in that area.',
  },
  weakBreak: {
    code: 'weak-break',
    text: 'Foul: with nothing pocketed, a break must drive at least four object balls to a rail.',
  },
} as const;

/** Fouls common to every game, most serious first. `null` when none applies. */
export function commonFoul(f: ShotFacts): Foul | null {
  if (f.cueOff) return FOULS.cueOff;
  if (f.scratch) return FOULS.scratch;
  if (f.off.length) return FOULS.objectOff(f.off[0]!);
  if (f.scoop) return FOULS.scoop;
  if (f.doubleHit) return FOULS.doubleHit;
  return null;
}
