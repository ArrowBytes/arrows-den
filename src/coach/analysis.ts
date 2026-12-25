import {
  simulate,
  type BallPos,
  type PhysicsParams,
  type Shot,
  type SimResult,
  type Table,
} from '../physics';
import { firstContact, ghostAim, marginOfError, pocketTarget, potted, solveAim, toDeg, wrap } from './aim';
import { pocketName } from './names';

export interface ShotAnalysis {
  /** One line: what happened. */
  headline: string;
  /** The most likely reason, in plain words. */
  cause: string;
  /** Exactly one thing to change. */
  fix: string;
  potted: boolean | null;
  /** Position verdict, separate from the pot. */
  position: 'good' | 'poor' | null;
  ideal: number | null;
  /** Signed aim error, degrees; positive means the aim was too far left. */
  errorDeg: number | null;
  /** Positive: hit too full. */
  thickDeg: number | null;
  cutDeg: number | null;
  cueDistance: number | null;
  objectDistance: number | null;
}

export interface AnalysisInput {
  start: readonly BallPos[];
  shot: Shot;
  result: SimResult;
  target: { ball: number; pocket: number } | null;
  /** Quality (0-1) of the next shot after a made pot, when the game goes on. */
  next: number | null;
  nextBall: number | null;
}

const empty: ShotAnalysis = {
  headline: '',
  cause: '',
  fix: '',
  potted: null,
  position: null,
  ideal: null,
  errorDeg: null,
  thickDeg: null,
  cutDeg: null,
  cueDistance: null,
  objectDistance: null,
};

export function analyseShot(q: AnalysisInput, t: Table, p: PhysicsParams): ShotAnalysis {
  const { start, shot, result, target } = q;
  if (result.strike?.miscue) {
    return {
      ...empty,
      headline: 'Miscue. The tip slid off the cue ball.',
      cause: 'The tip was past half a radius from the centre, where chalk stops holding.',
      fix: 'Keep the tip inside the dashed circle.',
    };
  }
  const c = firstContact(result, p);
  if (!c)
    return {
      ...empty,
      headline: 'The cue ball did not touch a ball.',
      cause: 'The aim line passed every ball.',
      fix: 'Tap the ball you want, then turn the aim from there.',
    };
  if (!target) {
    const any = result.events.find((e) => e.type === 'pocket' && e.ball !== 0);
    if (any?.type === 'pocket')
      return {
        ...empty,
        potted: true,
        headline: `The ${any.ball} went in the ${pocketName(any.pocket)}.`,
        cause: 'No pot was lined up beforehand, so there is nothing to compare.',
        fix: 'Pick a ball and a pocket before you shoot.',
      };
    return {
      ...empty,
      headline: `You hit the ${c.ball}. It was not lined up with a pocket.`,
      cause: '',
      fix: 'Pick a ball and a pocket before you shoot.',
    };
  }
  const { ball, pocket } = target;
  const where = `the ${pocketName(pocket)}`;
  const cue = start.find((b) => b.id === 0)!;
  const ob = start.find((b) => b.id === ball)!;
  const g = pocketTarget(t.pockets[pocket]!);
  const plain: Shot = { ...shot, miscueRoll: undefined };
  const made = potted(result, ball, pocket);
  const base = {
    ...empty,
    potted: made,
    cueDistance: Math.hypot(ob.x - cue.x, ob.y - cue.y),
    objectDistance: Math.hypot(g.x - ob.x, g.y - ob.y),
  };
  const direct = c.ball === ball;
  const sol = direct ? solveAim(start, plain, ball, g.x, g.y, t, p) : null;
  const idealSim = sol ? simulate(start, { ...plain, aim: sol.aim }, t, p, { record: true }) : null;
  const works = !!idealSim && potted(idealSim, ball, pocket);
  const err = sol ? wrap(shot.aim - sol.aim) : null;
  const idealContact = idealSim ? firstContact(idealSim, p) : null;
  // Signed by the ideal cut, so hitting past full onto the wrong side still counts as too thick.
  const thick =
    idealContact && direct && sol
      ? Math.abs(sol.cut) < 1e-6
        ? 0
        : (idealContact.cut - c.cut) * Math.sign(idealContact.cut)
      : null;
  const numbers = {
    ideal: sol?.aim ?? null,
    errorDeg: err === null ? null : toDeg(err),
    thickDeg: thick === null ? null : toDeg(thick),
    cutDeg: sol ? Math.abs(toDeg(sol.cut)) : null,
  };

  if (made) {
    const scratch = result.events.some((e) => (e.type === 'pocket' || e.type === 'off') && e.ball === 0);
    if (scratch) {
      return {
        ...base,
        ...numbers,
        position: 'poor',
        headline: `The ${ball} went in, but so did the cue ball.`,
        cause: 'The cue ball kept too much speed on the line it left the object ball.',
        fix:
          shot.b >= 0
            ? 'Hit the same pot one tip lower to change the cue ball’s line.'
            : 'Take some speed off and keep the same tip position.',
      };
    }
    if (q.next !== null && q.next < 0.3 && q.nextBall !== null) {
      return {
        ...base,
        ...numbers,
        position: 'poor',
        headline: `Pot made. Position missed: there is no easy shot on the ${q.nextBall}.`,
        cause: 'The aim was right. Speed or tip height left the cue ball in the wrong place.',
        fix: positionFix(q, t, p),
      };
    }
    const m = sol && works ? marginOfError(start, { ...plain, aim: sol.aim }, ball, pocket, t, p) : null;
    const room = m && err !== null ? 1 - Math.abs(err) / Math.max(1e-6, err > 0 ? m.left : m.right) : 1;
    return {
      ...base,
      ...numbers,
      position: q.next === null ? null : 'good',
      headline: `The ${ball} went in ${where}.`,
      cause: room < 0.3 ? 'It only just dropped.' : 'Clean through the middle of the shot.',
      fix:
        room < 0.3 && err !== null
          ? `Aim ${side(-err)} by ${Math.abs(toDeg(err)).toFixed(2)}° for more room.`
          : 'Repeat it.',
    };
  }

  const headline = `The ${ball} missed ${where}.`;
  if (!direct) {
    return {
      ...base,
      headline: `The cue ball hit the ${c.ball}, not the ${ball}.`,
      cause: 'Another ball was in the way, or the path bent into it.',
      fix: 'Check that the whole width of the cue ball fits past the blocker.',
    };
  }
  const obPath = result.events.find((e) => e.type === 'cushion' && e.ball === ball);
  const rolled = result.balls.find((b) => b.id === ball)!;
  if (works && err !== null && !obPath && rolled.s === 0) {
    const early = result.events.some(
      (e) => e.type === 'ball' && e.a !== 0 && e.b !== 0 && (e.a === ball || e.b === ball),
    );
    if (!early)
      return {
        ...base,
        ...numbers,
        headline: `The ${ball} stopped short of ${where}.`,
        cause: 'The line may have been fine, but the ball ran out of speed.',
        fix: 'Hit it harder; thin cuts pass on less speed than they seem to.',
      };
  }
  if (!sol)
    return {
      ...base,
      headline,
      cause: 'From here that pocket is not open for a direct cut.',
      fix: 'Look for another pocket, a bank or a safety.',
    };
  if (!works) {
    const softer = simulate(start, { ...plain, aim: sol.aim, speed: shot.speed * 0.55 }, t, p);
    if (potted(softer, ball, pocket))
      return {
        ...base,
        ...numbers,
        headline,
        cause: 'At that speed the pocket spits the ball out, even on a good line.',
        fix: 'Play the same shot at about half the speed.',
      };
    const faster = simulate(start, { ...plain, aim: sol.aim, speed: shot.speed * 1.6 }, t, p);
    if (potted(faster, ball, pocket))
      return {
        ...base,
        ...numbers,
        headline,
        cause: 'There was not enough speed to reach the pocket.',
        fix: 'Play the same shot harder.',
      };
    return {
      ...base,
      ...numbers,
      headline,
      cause: 'Another ball or the edge of the pocket closes that path.',
      fix: 'Pick a different pocket for this ball.',
    };
  }
  const e = Math.abs(toDeg(err!));
  const amount = `${e.toFixed(e < 0.1 ? 2 : 1)}°`;
  // Side spin: does the same aim pot it without the side?
  if (Math.abs(shot.a) > 0.08) {
    const clean = simulate(start, { ...plain, a: 0 }, t, p);
    if (potted(clean, ball, pocket)) {
      return {
        ...base,
        ...numbers,
        headline,
        cause: `Sidespin moved the shot by ${amount}. The same aim with a centre hit goes in.`,
        fix: 'Use no sidespin here until you need it for position.',
      };
    }
  }
  const ghost = ghostAim(cue, ob, g.x, g.y, p.R);
  const fromGhost = Math.abs(toDeg(wrap(shot.aim - ghost.aim)));
  const thrown = Math.abs(toDeg(c.throwAngle));
  if (fromGhost < 0.12 && Math.abs(shot.a) < 0.05 && thrown > 0.6) {
    return {
      ...base,
      ...numbers,
      headline,
      cause: `You aimed at the exact ghost-ball line, but friction threw the ${ball} ${thrown.toFixed(1)}° off it.`,
      fix: `Cut it slightly thinner: aim ${side(-err!)} by ${amount}.`,
    };
  }
  const how =
    Math.abs(sol.cut) < 0.035
      ? `${amount} to the ${err! > 0 ? 'left' : 'right'} of the line`
      : `too ${thick! > 0 ? 'thick' : 'thin'}, with the aim off by ${amount}`;
  return {
    ...base,
    ...numbers,
    headline,
    cause: `You hit it ${how}.`,
    fix: `Same speed, but aim ${side(-err!)} by ${amount}.`,
  };
}

const side = (e: number): string => (e > 0 ? 'left' : 'right');

/** Try small changes of height and speed on the ideal line; report the one that would have helped most. */
function positionFix(q: AnalysisInput, t: Table, p: PhysicsParams): string {
  const nextBall = q.nextBall!;
  const tries: { say: string; shot: Partial<Shot> }[] = [
    { say: 'Same pot with less speed.', shot: { speed: q.shot.speed * 0.7 } },
    { say: 'Same pot with more speed.', shot: { speed: q.shot.speed * 1.35 } },
    { say: 'Same pot with one tip more follow.', shot: { b: Math.min(0.5, q.shot.b + 0.25) } },
    { say: 'Same pot with one tip more draw.', shot: { b: Math.max(-0.5, q.shot.b - 0.25) } },
  ];
  const g = pocketTarget(t.pockets[q.target!.pocket]!);
  let best = {
    d: Infinity,
    say: 'Plan where the cue ball should stop before you shoot, then choose the speed.',
  };
  for (const k of tries) {
    const s: Shot = { ...q.shot, ...k.shot, miscueRoll: undefined };
    const a = solveAim(q.start, s, q.target!.ball, g.x, g.y, t, p);
    if (!a) continue;
    const r = simulate(q.start, { ...s, aim: a.aim }, t, p);
    const c = r.balls.find((b) => b.id === 0)!;
    const n = r.balls.find((b) => b.id === nextBall);
    if (c.s !== 0 || !n || n.s !== 0 || !potted(r, q.target!.ball, q.target!.pocket)) continue;
    // Prefer a short distance with a cut under about 45 degrees to some pocket.
    let score = Infinity;
    for (const o of t.pockets) {
      const h = pocketTarget(o);
      const v = ghostAim({ id: 0, x: c.x, y: c.y }, { id: nextBall, x: n.x, y: n.y }, h.x, h.y, p.R);
      if (Math.abs(v.cut) < 0.85)
        score = Math.min(
          score,
          Math.hypot(c.x - n.x, c.y - n.y) + Math.hypot(h.x - n.x, h.y - n.y) + Math.abs(v.cut) * 0.5,
        );
    }
    if (score < best.d) best = { d: score, say: k.say };
  }
  return best.say;
}
