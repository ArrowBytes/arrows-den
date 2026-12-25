import {
  DEFAULT_PARAMS,
  cueSpeedFor,
  makeTable,
  type PhysicsParams,
  type Shot,
  type Table,
} from '../src/physics';
import { newBall, S, type Ball } from '../src/physics/ball';

export const P: PhysicsParams = { ...DEFAULT_PARAMS };
export const IDEAL: PhysicsParams = { ...P, eBall: 1, muBallA: 0, muBallB: 0 };
export const T: Table = makeTable('9ft', 'standard', P);
/** A table so large that nothing reaches a rail: isolates cloth and ball-ball behaviour. */
export const OPEN: Table = { ...T, cushions: [], pockets: [], halfL: 1e4, halfW: 1e4 };
export const deg = (r: number): number => (r * 180) / Math.PI;
export const rad = (d: number): number => (d * Math.PI) / 180;

export const shot = (o: Partial<Shot> & { ball?: number }): Shot => {
  const { ball, ...rest } = o;
  const cue = rest.cue ?? 'playing';
  return {
    aim: 0,
    elevation: 0,
    a: 0,
    b: 0,
    cue,
    shaft: 'standard',
    speed: cueSpeedFor(ball ?? 1, cue, P),
    ...rest,
  };
};

export function launched(
  id: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  roll: 'stun' | 'roll',
): Ball {
  const b = newBall(id, x, y, P.R);
  b.vx = vx;
  b.vy = vy;
  b.s = S.Sliding;
  if (roll === 'roll') {
    b.wx = -vy / P.R;
    b.wy = vx / P.R;
  }
  return b;
}
