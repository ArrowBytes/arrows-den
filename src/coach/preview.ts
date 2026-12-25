import {
  simulate,
  type BallPos,
  type PhysicsParams,
  type Shot,
  type SimResult,
  type Table,
} from '../physics';
import { firstContact, wrap, type FirstContact } from './aim';

export interface Preview {
  sim: SimResult;
  contact: FirstContact | null;
  /** Launch direction minus aim. */
  squirt: number;
  /** Extra sideways angle gained from the curved path before contact. */
  swerve: number;
  /** Pocket the first ball ends up in, or null. */
  pocket: number | null;
  cuePocketed: boolean;
}

/** Run the real engine for the current shot. Nothing here is a simplified line. */
export function computePreview(
  balls: readonly BallPos[],
  shot: Shot,
  table: Table,
  p: PhysicsParams,
): Preview {
  const sim = simulate(balls, { ...shot, miscueRoll: undefined }, table, p, { record: true });
  const contact = firstContact(sim, p);
  const squirt = sim.strike?.squirt ?? 0;
  const cue = balls.find((b) => b.id === 0);
  let swerve = 0;
  if (contact && cue) {
    const d = Math.hypot(contact.gx - cue.x, contact.gy - cue.y);
    const direct = !sim.events.some((e) => e.type === 'cushion' && e.ball === 0 && e.t < contact.t);
    if (d > 0.02 && direct)
      swerve = wrap(Math.atan2(contact.gy - cue.y, contact.gx - cue.x) - shot.aim - squirt);
  }
  const drop = contact ? sim.events.find((e) => e.type === 'pocket' && e.ball === contact.ball) : undefined;
  return {
    sim,
    contact,
    squirt,
    swerve,
    pocket: drop?.type === 'pocket' ? drop.pocket : null,
    cuePocketed: sim.events.some((e) => (e.type === 'pocket' || e.type === 'off') && e.ball === 0),
  };
}

/** Deflection of a naturally rolling cue ball for a given cut: about 34 degrees near a half-ball hit. */
export const naturalAngle = (cut: number): number => {
  const s = Math.sin(Math.abs(cut));
  const c = Math.cos(cut);
  return Math.atan2(s * c, s * s + 0.4);
};
