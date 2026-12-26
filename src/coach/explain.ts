import { MPH, TIP_UNIT, speedLabel, type RailId } from '../physics';
import { toDeg } from './aim';
import type { CoachShot } from './advise';
import { capital, pocketName } from './names';

const RAIL: Record<RailId, string> = {
  head: 'head rail',
  foot: 'foot rail',
  left: 'left rail',
  right: 'right rail',
};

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
  /** Where to send the cue ball, by the ghost ball. */
  hit: string;
  /** Tip and speed. */
  stroke: string;
  /** What the cue ball does and what it leaves. */
  next: string;
  /** Only when something is likely to go wrong. */
  risk: string | null;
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

export function explain(s: CoachShot): CoachText {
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
  const stroke =
    s.kind === 'break'
      ? `Centre ball, about ${Math.round(s.input.speed / MPH)} mph. A square hit matters more than speed.`
      : `${capital(tip)}, ${speed} speed.${jump} Both are set for you.`;

  const fix = Math.abs(toDeg(s.correction));
  const ghost = (away: string): string =>
    `Picture a ball touching the ${s.ball} on the side away from ${away}. That is the pale ball on the table: send the cue ball exactly there.`;
  const eye = f ? ` From behind the cue ball it is a ${f.name.toLowerCase()}. ${f.aim}` : '';
  const hit = (() => {
    switch (s.kind) {
      case 'break':
        return `Aim straight through the middle of the ${s.ball}.`;
      case 'kick':
        return `Aim at the ${rails}, not at the ball. Follow the yellow line to the spot on the rail.`;
      case 'combination':
        return ghost(`the ${s.pots}'s own ghost ball`) + eye;
      case 'bank':
        return ghost(`the spot where it meets the ${rails}`) + eye;
      case 'safety':
        return `Send the cue ball to the pale ball beside the ${s.ball}.${eye}`;
      default:
        return `${ghost(`${where} pocket`)}${eye}${fix > 0.08 ? ` The yellow line already allows ${fix.toFixed(1)}° for throw.` : ''}`;
    }
  })();

  const next = (() => {
    if (s.kind === 'break') return 'Try to stop the cue ball near the middle of the table.';
    if (s.kind === 'safety') return `${cueSentence(s)} No pot is worth the risk, so leave a hard shot.`;
    const stop = s.sim.balls.some((b) => b.id === 0 && b.s === 0) ? ' Stop it in the circle.' : '';
    return s.wins ? 'This one wins the rack. Just make it.' : cueSentence(s) + stop;
  })();
  const risk = (() => {
    if (s.scratch > 0.04 && s.scratchPocket !== null) {
      const cause =
        s.scratchSpeed > 0
          ? 'Hitting too hard'
          : s.scratchSpeed < 0
            ? 'Hitting too softly'
            : 'A slightly wrong hit';
      return `Careful: ${cause.toLowerCase()} can scratch in the ${pocketName(s.scratchPocket)}.`;
    }
    if (s.kind === 'jump') return 'Careful: too little height clips the ball in the way.';
    return s.contact && Math.abs(s.contact.cut) > 0.7 ? 'Thin cuts are usually hit too thick.' : null;
  })();
  return { title, hit, stroke, next, risk };
}
