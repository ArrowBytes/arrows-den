import { MPH, TIP_UNIT, speedLabel, type BallPos, type PhysicsParams, type RailId } from '../physics';
import { toDeg } from './aim';
import type { CoachShot } from './advise';
import { capital, pocketName } from './names';

const RAIL: Record<RailId, string> = {
  head: 'head rail',
  foot: 'foot rail',
  left: 'left rail',
  right: 'right rail',
};
const pct = (v: number): string => `${Math.round(v * 100)}%`;

export function tipPhrase(a: number, b: number): string {
  const part = (v: number, pos: string, neg: string): string => {
    const n = Math.round((Math.abs(v) / TIP_UNIT) * 2) / 2;
    if (!n) return '';
    const amount =
      n === 0.5
        ? 'half a tip'
        : n === 1
          ? 'one tip'
          : n === 1.5
            ? 'one and a half tips'
            : n === 2
              ? 'two tips'
              : `${n} tips`;
    return `${amount} ${v > 0 ? pos : neg}`;
  };
  const list = [part(b, 'above centre', 'below centre'), part(a, 'to the right', 'to the left')].filter(
    Boolean,
  );
  return list.length ? list.join(' and ') : 'centre ball';
}

/** How to see the hit from behind the cue ball. */
export function fractionPhrase(fraction: number, cut: number): { name: string; aim: string } {
  const side = cut > 0 ? 'right' : 'left';
  if (fraction > 0.93) return { name: 'Full hit', aim: 'Aim through the middle of the ball.' };
  if (fraction > 0.625)
    return { name: 'Three-quarter hit', aim: `Aim halfway between the middle and the ${side} edge.` };
  if (fraction > 0.375)
    return { name: 'Half-ball hit', aim: `Aim the centre of the cue at the ${side} edge.` };
  if (fraction > 0.17)
    return { name: 'Quarter-ball hit', aim: `Aim just outside the ${side} edge, a quarter of a ball away.` };
  return { name: 'Thin hit', aim: `Brush the ${side} edge.` };
}

export interface CoachText {
  title: string;
  /** One paragraph: hit, tip, speed, cue-ball path. */
  how: string;
  why: string;
  risk: string;
  /** Walk-through lines, in order. */
  steps: { key: 'place' | 'see' | 'aim' | 'tip' | 'speed' | 'finish'; text: string }[];
}

function cuePath(s: CoachShot): { rails: string[]; end: { x: number; y: number } | null; dist: number } {
  const from = s.contact?.t ?? 0;
  const rails: string[] = [];
  for (const e of s.sim.events)
    if (e.type === 'cushion' && e.ball === 0 && e.t > from && rails[rails.length - 1] !== RAIL[e.rail])
      rails.push(RAIL[e.rail]);
  const c = s.sim.balls.find((b) => b.id === 0);
  const g = s.contact;
  return {
    rails,
    end: c && c.s === 0 ? { x: c.x, y: c.y } : null,
    dist: c && g ? Math.hypot(c.x - g.gx, c.y - g.gy) : 0,
  };
}

function cueSentence(s: CoachShot): string {
  const { rails, end, dist } = cuePath(s);
  const nb = s.nextBall !== null ? s.sim.balls.find((b) => b.id === s.nextBall && b.s === 0) : undefined;
  const leave = (() => {
    if (!nb || !end || s.pots === null) return '';
    const d = Math.hypot(nb.x - end.x, nb.y - end.y);
    return `${d < 0.65 ? 'a short' : d < 1.3 ? 'a medium-length' : 'a long'} shot on the ${s.nextBall}`;
  })();
  const roll = s.contact?.rollRatio ?? 1;
  const move =
    rails.length === 0
      ? dist < 0.1
        ? 'stops almost where it hits'
        : roll < -0.1
          ? 'draws back'
          : roll < 0.35
            ? 'slides a little to the side'
            : 'rolls forward'
      : rails.length === 1
        ? `comes off the ${rails[0]}`
        : rails.length === 2
          ? `goes off the ${rails[0]}, then the ${rails[1]}`
          : `travels round the table off ${rails.length} rails`;
  return leave ? `The cue ball ${move} and leaves ${leave}.` : `The cue ball ${move}.`;
}

export function explain(
  s: CoachShot,
  p: PhysicsParams,
  balls: readonly BallPos[],
  other?: CoachShot,
): CoachText {
  const speed = speedLabel(s.input.speed / MPH);
  const where = s.pocket !== null ? `the ${pocketName(s.pocket)}` : '';
  const f = s.contact ? fractionPhrase(s.contact.fraction, s.contact.cut) : null;
  const cut = s.contact ? Math.abs(toDeg(s.contact.cut)) : 0;
  const tip = tipPhrase(s.input.a, s.input.b);
  const rails = s.rails.map((r) => RAIL[r]).join(' and the ');
  const title = (() => {
    switch (s.kind) {
      case 'break':
        return `Break: hit the ${s.ball} full.`;
      case 'combination':
        return `Play the ${s.ball} into the ${s.pots}, sending the ${s.pots} to ${where}.`;
      case 'bank':
        return `Bank the ${s.ball} off the ${rails} into ${where}.`;
      case 'kick':
        return `Kick off the ${rails} to reach the ${s.ball}.`;
      case 'jump':
        return `Jump to the ${s.ball} and pot it in ${where}.`;
      case 'safety':
        return `Play safe off the ${s.ball}.`;
      default:
        return `${cut < 4 ? 'Pot' : 'Cut'} the ${s.ball} ${cut < 4 ? 'straight ' : ''}into ${where}.`;
    }
  })();
  const jump =
    s.kind === 'jump'
      ? ` Use the jump cue, raised to ${Math.round(toDeg(s.input.elevation))}°, and strike firmly through the ball.`
      : '';
  const how =
    s.kind === 'break'
      ? `Centre ball, about ${Math.round(s.input.speed / MPH)} mph. A square hit matters more than speed: the cue ball should stop near the middle of the table.`
      : `${s.kind === 'kick' ? '' : `${f?.name ?? 'Full hit'}, `}${s.kind === 'kick' ? capital(tip) : tip}, ${speed} speed.${jump} ${cueSentence(s)}`;

  const why = (() => {
    if (s.kind === 'break')
      return `In simulated breaks at your level, a ball dropped ${pct(s.chance)} of the time.`;
    if (s.kind === 'safety')
      return `No pot here is worth the risk. This legal hit usually leaves ${s.leaves < 0.25 ? 'nothing easy' : 'only a hard shot'}: about ${pct(s.leaves)} for the next player.`;
    if (s.kind === 'kick')
      return `The ${s.ball} is hidden, so the first job is a legal hit. You would manage it about ${pct(s.chance)} of the time.`;
    const base = `At your level it goes in about ${pct(s.chance)} of the time`;
    if (s.wins) return `${base}, and it wins the rack.`;
    const tail =
      s.nextBall !== null
        ? `, and the next shot is ${s.next > 0.7 ? 'usually easy' : s.next > 0.4 ? 'reasonable' : 'still work'} (${pct(s.next)}).`
        : '.';
    if (other && other.chance > s.chance + 0.06 && other.pots !== null)
      return `${base}${tail} There is an easier pot, but it leaves a worse next shot.`;
    return base + tail;
  })();
  const risk = (() => {
    if (s.scratch > 0.04 && s.scratchPocket !== null) {
      const cause =
        s.scratchSpeed > 0
          ? 'Hitting too hard'
          : s.scratchSpeed < 0
            ? 'Hitting too softly'
            : 'A slightly wrong hit';
      return `${cause} risks a scratch in the ${pocketName(s.scratchPocket)} (${pct(s.scratch)}).`;
    }
    if (s.kind === 'break') return 'An off-centre hit sends the cue ball flying toward a side pocket.';
    if (s.foul - s.scratch > 0.12)
      return s.kind === 'jump'
        ? 'Too little height clips the blocking ball.'
        : `A poor hit fouls: ${pct(s.foul)} of attempts.`;
    if (s.kind === 'safety')
      return s.leaves > 0.3
        ? 'Wrong speed can open up a shot.'
        : 'Little can go wrong if the speed is right.';
    if (s.leaves > 0.45 && s.pots !== null && s.chance < 0.9)
      return `If you miss, the balls are left open (${pct(s.leaves)} for the next shot).`;
    if (s.contact && Math.abs(s.contact.cut) > 0.7)
      return 'Thin cuts are usually hit too thick. Trust the edge.';
    if (s.kind === 'kick') return 'Speed changes the rebound angle, so keep it as planned.';
    if (s.chance < 0.35) return 'This is a low-percentage shot, so mind where the balls end up if it misses.';
    if (s.next < 0.5 && s.nextBall !== null) return 'The pot is the easy part. Speed decides the next shot.';
    return 'The main danger is rushing it.';
  })();

  const steps: CoachText['steps'] = [];
  if (s.place)
    steps.push({
      key: 'place',
      text: `Set the cue ball down ${placeWords(s.place, balls)}. That gives a comfortable angle.`,
    });
  steps.push({
    key: 'see',
    text:
      s.kind === 'pot'
        ? `Stand behind the ${s.ball} and look down the line to ${where}. The spot to hit is on the far side from the pocket.`
        : `${title} Picture the whole path before you bend down.`,
  });
  const fix = Math.abs(toDeg(s.correction));
  steps.push({
    key: 'aim',
    text:
      s.kind === 'kick'
        ? `Aim at the ${rails} first, not at the ball. Turn the cue to the marked line.`
        : `${f?.aim ?? ''}${s.kind === 'pot' && fix > 0.08 ? ` The marked line already includes ${fix.toFixed(1)}° for throw${Math.abs(s.input.a) > 0.05 ? ' and squirt' : ''}.` : ''}`,
  });
  steps.push({ key: 'tip', text: `Set the tip: ${tip}.${jump}` });
  steps.push({
    key: 'speed',
    text: `${capital(speed)} speed, about ${(s.input.speed / MPH).toFixed(0)} mph.`,
  });
  steps.push({ key: 'finish', text: `${cueSentence(s)} ${risk} When you are ready, shoot.` });
  void p;
  return { title, how, why, risk, steps };
}

function placeWords(at: { x: number; y: number }, balls: readonly BallPos[]): string {
  const near = balls
    .filter((b) => b.id !== 0)
    .map((b) => ({ id: b.id, d: Math.hypot(b.x - at.x, b.y - at.y) }))
    .sort((a, b) => a.d - b.d)[0];
  return near
    ? `about ${Math.round(near.d * 100)} cm from the ${near.id}, where the marker is`
    : 'where the marker is';
}
