import type { ShotFacts } from './facts';
import { commonFoul, FOULS, type BallInHand, type Decision, type Foul, type Outcome } from './types';

export type Group = 'solids' | 'stripes';
export const groupOf = (b: number): Group | null =>
  b === 8 || b === 0 ? null : b < 8 ? 'solids' : 'stripes';

export type Call = { ball: number; pocket: number } | 'safety';

/** WPA Rules of Play, section 4 (effective 2025-09-15). */
export interface EightBallState {
  kind: 'eight';
  players: 1 | 2;
  current: number;
  breaker: number;
  onTable: number[];
  phase: 'break' | 'play' | 'over';
  groups: [Group, Group] | null;
  call: Call | null;
  ballInHand: BallInHand;
  decision: (Decision & { kind: 'break' }) | null;
  winner: number | null;
  score: number[];
}

export const newEightBall = (players: 1 | 2, breaker = 0, score = [0, 0]): EightBallState => ({
  kind: 'eight',
  players,
  current: breaker,
  breaker,
  onTable: Array.from({ length: 15 }, (_, i) => i + 1),
  phase: 'break',
  groups: null,
  call: null,
  ballInHand: 'kitchen',
  decision: null,
  winner: null,
  score,
});

const flip = (g: Group): Group => (g === 'solids' ? 'stripes' : 'solids');
const cleared = (onTable: readonly number[], g: Group): boolean => !onTable.some((b) => groupOf(b) === g);

/** Balls the shooter may contact first (and call). */
export function legalTargets(s: EightBallState): number[] {
  const g = s.groups?.[s.current];
  if (!g) {
    const open = s.onTable.filter((b) => b !== 8);
    // Open table with one group gone: the shooter may claim it and play the 8.
    return cleared(s.onTable, 'solids') || cleared(s.onTable, 'stripes') ? [...open, 8] : open;
  }
  const mine = s.onTable.filter((b) => groupOf(b) === g);
  return mine.length ? mine : [8];
}

const opt = (id: string, label: string): { id: string; label: string } => ({ id, label });

export function applyEightBall(prev: EightBallState, f: ShotFacts): Outcome<EightBallState> {
  const s: EightBallState = {
    ...prev,
    score: [...prev.score],
    call: null,
    ballInHand: 'none',
    decision: null,
    phase: 'play',
  };
  const me = prev.current;
  const opp = prev.players === 2 ? 1 - me : me;
  const down = [...f.pocketed.map((q) => q.ball), ...f.off];
  const eightPocketed = f.pocketed.some((q) => q.ball === 8);
  const eightOff = f.off.includes(8);
  s.onTable = prev.onTable.filter((b) => !down.includes(b));
  const done = (message: string, foul: Foul | null = null, spot: number[] = []): Outcome<EightBallState> => ({
    state: s,
    spot,
    action: 'none',
    foul,
    message,
  });
  const spotEight = (): number[] => {
    s.onTable.push(8);
    return [8];
  };
  const finish = (winner: number | null): void => {
    s.phase = 'over';
    s.winner = winner;
    if (winner !== null) s.score[winner]!++;
  };

  if (prev.phase === 'break') {
    let foul = commonFoul(f);
    if (!foul && f.firstHit === null) foul = FOULS.noHit;
    if (foul) {
      s.current = opp;
      if (eightPocketed) {
        s.decision = {
          kind: 'break',
          player: opp,
          prompt: 'The 8 went in on a foul break.',
          options: [
            opt('spot-kitchen', 'Spot the 8, ball in hand behind the head string'),
            opt('rebreak', 'Re-rack and break'),
          ],
        };
        return done(foul.text, foul, spotEight());
      }
      const spot = eightOff ? spotEight() : [];
      if (f.scratch || f.cueOff) {
        // The cue ball has to be placed somewhere, so "accept in position" cannot apply.
        s.ballInHand = 'kitchen';
        return done(`${foul.text} Ball in hand behind the head string.`, foul, spot);
      }
      s.decision = {
        kind: 'break',
        player: opp,
        prompt: 'Foul on the break.',
        options: [opt('accept', 'Play from here'), opt('kitchen', 'Ball in hand behind the head string')],
      };
      return done(foul.text, foul, spot);
    }
    if (eightPocketed) {
      s.decision = {
        kind: 'break',
        player: me,
        prompt: 'The 8 went in on the break. It is not a win, but you choose.',
        options: [opt('accept', 'Spot the 8 and continue'), opt('rebreak', 'Re-rack and break again')],
      };
      return done('The 8 went in on the break.', null, spotEight());
    }
    if (!f.pocketed.length && f.objectRails < 4) {
      s.decision = {
        kind: 'break',
        player: opp,
        prompt: 'Illegal break: nothing pocketed and fewer than four balls reached a rail.',
        options:
          prev.players === 2
            ? [
                opt('accept', 'Play from here'),
                opt('rebreak', 'Re-rack and break yourself'),
                opt('rebreak-same', 'Make them break again'),
              ]
            : [opt('accept', 'Play from here'), opt('rebreak', 'Re-rack and break again')],
      };
      return done('Illegal break.');
    }
    if (!f.pocketed.length) s.current = opp;
    return done(
      f.pocketed.length
        ? 'Good break. The table is still open.'
        : 'Legal break, nothing down. The table is open.',
    );
  }

  const legal = legalTargets(prev);
  const group = prev.groups?.[me] ?? null;
  let foul = commonFoul(f);
  if (!foul) {
    if (f.firstHit === null) foul = FOULS.noHit;
    else if (!legal.includes(f.firstHit)) {
      foul = FOULS.wrongBall(
        legal.length === 1 && legal[0] === 8
          ? 'the 8'
          : group
            ? `one of your ${group}`
            : 'a solid or a stripe',
        f.firstHit,
      );
    } else if (prev.ballInHand === 'kitchen' && f.firstHitBehindHead && !f.crossedHeadFirst)
      foul = FOULS.kitchen;
    else if (!f.railAfterContact) foul = FOULS.noRail;
  }
  const call = prev.call;
  const made =
    call !== null &&
    call !== 'safety' &&
    f.pocketed.some((q) => q.ball === call.ball && q.pocket === call.pocket);

  if (eightPocketed || eightOff) {
    const onEight =
      legal.includes(8) &&
      (group !== null || cleared(prev.onTable, 'solids') || cleared(prev.onTable, 'stripes'));
    const good = !foul && !eightOff && onEight && made && call.ball === 8;
    if (good) {
      finish(me);
      return done('The 8 is down in the called pocket. Rack won!');
    }
    const why = eightOff
      ? 'the 8 left the table'
      : foul
        ? 'the 8 went in on a foul'
        : !onEight
          ? 'the 8 went in before the group was cleared'
          : 'the 8 went into a pocket that was not called';
    finish(prev.players === 2 ? opp : null);
    const text = `Rack lost: ${why}.`;
    return done(text, { code: 'eight-loss', text });
  }
  if (foul) {
    s.current = opp;
    s.ballInHand = 'table';
    return done(`${foul.text} Ball in hand anywhere.`, foul);
  }
  if (call === 'safety') {
    s.current = opp;
    return done('Safety played. Turn passes.');
  }
  if (made) {
    const g = groupOf((call as { ball: number }).ball);
    if (!prev.groups && g) {
      s.groups = me === 0 ? [g, flip(g)] : [flip(g), g];
      return done(`Called ball made. ${prev.players === 2 ? 'You have' : 'You are on'} ${g}.`);
    }
    return done('Called ball made. Keep shooting.');
  }
  s.current = opp;
  return done(
    f.pocketed.length ? 'A ball went in, but not the one you called.' : 'No called ball made. Turn passes.',
  );
}

export function decideEightBall(
  prev: EightBallState,
  option: string,
): { state: EightBallState; action: 'none' | 'rerack' } {
  const d = prev.decision;
  if (!d) return { state: prev, action: 'none' };
  if (option === 'rebreak')
    return { state: newEightBall(prev.players, d.player, prev.score), action: 'rerack' };
  if (option === 'rebreak-same')
    return { state: newEightBall(prev.players, prev.breaker, prev.score), action: 'rerack' };
  return {
    state: {
      ...prev,
      decision: null,
      current: d.player,
      ballInHand: option === 'kitchen' || option === 'spot-kitchen' ? 'kitchen' : 'none',
    },
    action: 'none',
  };
}
