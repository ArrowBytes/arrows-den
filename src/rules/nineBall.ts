import type { ShotFacts } from './facts';
import { commonFoul, FOULS, type BallInHand, type Decision, type Foul, type Outcome } from './types';

/** WPA Rules of Play, section 5 (effective 2025-09-15) with Regulation 16 and the February 2026 changes. */
export interface NineBallState {
  kind: 'nine';
  players: 1 | 2;
  current: number;
  breaker: number;
  onTable: number[];
  phase: 'break' | 'play' | 'over';
  /** True only for the shot straight after a legal break. */
  canPushOut: boolean;
  pushOut: boolean;
  fouls: number[];
  ballInHand: BallInHand;
  decision: (Decision & { kind: 'push' | 'illegal-break' }) | null;
  winner: number | null;
  score: number[];
  threeBallRule: boolean;
}

export const newNineBall = (
  players: 1 | 2,
  breaker = 0,
  score = [0, 0],
  threeBallRule = true,
): NineBallState => ({
  kind: 'nine',
  players,
  current: breaker,
  breaker,
  onTable: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  phase: 'break',
  canPushOut: false,
  pushOut: false,
  fouls: [0, 0],
  ballInHand: 'kitchen',
  decision: null,
  winner: null,
  score,
  threeBallRule,
});

const other = (s: NineBallState): number => (s.players === 2 ? 1 - s.current : s.current);
export const lowest = (s: NineBallState): number => Math.min(...s.onTable);

export function applyNineBall(prev: NineBallState, f: ShotFacts): Outcome<NineBallState> {
  const s: NineBallState = {
    ...prev,
    fouls: [...prev.fouls],
    score: [...prev.score],
    canPushOut: false,
    pushOut: false,
    ballInHand: 'none',
    decision: null,
  };
  const me = prev.current;
  const isBreak = prev.phase === 'break';
  const target = lowest(prev);
  const spot: number[] = [];
  const down = [...f.pocketed.map((q) => q.ball), ...f.off];
  const nineDown = f.pocketed.some((q) => q.ball === 9);

  let foul: Foul | null = commonFoul(f);
  if (!foul && !prev.pushOut) {
    if (f.firstHit === null) foul = FOULS.noHit;
    else if (f.firstHit !== target) foul = FOULS.wrongBall(`the ${target}`, f.firstHit);
    else if (isBreak && !f.pocketed.length && f.objectRails < 4) foul = FOULS.weakBreak;
    else if (!isBreak && !f.railAfterContact) foul = FOULS.noRail;
  }
  s.phase = 'play';
  s.onTable = prev.onTable.filter((b) => !down.includes(b));
  const respotNine = (): void => {
    if (down.includes(9)) {
      spot.push(9);
      s.onTable.push(9);
    }
  };
  const win = (player: number): void => {
    s.phase = 'over';
    s.winner = player;
    s.score[player]!++;
  };

  if (foul) {
    respotNine();
    s.fouls[me]!++;
    if (s.fouls[me]! >= 3) {
      const lost = `${foul.text} That is three fouls in a row, which loses the rack.`;
      if (s.players === 2) win(1 - me);
      else {
        s.phase = 'over';
        s.winner = null;
      }
      return { state: s, spot, action: 'none', foul: { ...foul, text: lost }, message: lost };
    }
    s.current = other(prev);
    s.ballInHand = 'table';
    const warn = s.fouls[me] === 2 ? ' You are on two fouls: a third in a row loses the rack.' : '';
    return { state: s, spot, action: 'none', foul, message: `${foul.text} Ball in hand anywhere.${warn}` };
  }
  s.fouls[me] = 0;

  if (prev.pushOut) {
    respotNine();
    s.decision = {
      kind: 'push',
      player: other(prev),
      prompt: 'Your opponent pushed out. Take this shot, or give it back?',
      options: [
        { id: 'take', label: 'Take the shot' },
        { id: 'pass', label: 'Give it back' },
      ],
    };
    return { state: s, spot, action: 'none', foul: null, message: 'Push-out played.' };
  }

  if (isBreak && prev.threeBallRule && f.breakPoints < 3) {
    respotNine();
    s.decision = {
      kind: 'illegal-break',
      player: other(prev),
      prompt: `Only ${f.breakPoints} ${f.breakPoints === 1 ? 'ball was' : 'balls were'} pocketed or crossed the head string; a legal break needs three.`,
      options:
        prev.players === 2
          ? [
              { id: 'accept', label: 'Play from here' },
              { id: 'pass', label: 'Hand it back' },
            ]
          : [
              { id: 'accept', label: 'Play from here' },
              { id: 'rebreak', label: 'Break again' },
            ],
    };
    return {
      state: s,
      spot,
      action: 'none',
      foul: null,
      message: 'Illegal break under the three-ball rule.',
    };
  }
  if (nineDown) {
    win(me);
    return {
      state: s,
      spot,
      action: 'none',
      foul: null,
      message: isBreak ? 'The 9 went in on the break. Rack won!' : 'The 9 is down. Rack won!',
    };
  }
  s.canPushOut = isBreak && prev.players === 2;
  if (f.pocketed.length) {
    return {
      state: s,
      spot,
      action: 'none',
      foul: null,
      message: `${list(f.pocketed.map((q) => q.ball))} down. Next: the ${lowest(s)}.`,
    };
  }
  s.current = other(prev);
  return {
    state: s,
    spot,
    action: 'none',
    foul: null,
    message: isBreak
      ? `Legal break, nothing down. Next: the ${lowest(s)}.`
      : `No ball down. ${prev.players === 2 ? 'Turn passes.' : 'Keep going.'}`,
  };
}

export function decideNineBall(
  prev: NineBallState,
  option: string,
): { state: NineBallState; action: 'none' | 'rerack' } {
  const d = prev.decision;
  if (!d) return { state: prev, action: 'none' };
  const s: NineBallState = { ...prev, decision: null, canPushOut: false };
  if (option === 'rebreak')
    return {
      state: newNineBall(prev.players, prev.breaker, prev.score, prev.threeBallRule),
      action: 'rerack',
    };
  if (option === 'pass') {
    s.current = 1 - d.player;
    // Regulation 16: a breaker who gets the table back may push out.
    s.canPushOut = d.kind === 'illegal-break';
  } else s.current = d.player;
  return { state: s, action: 'none' };
}

const list = (b: number[]): string =>
  b.length === 1 ? `The ${b[0]}` : `The ${b.slice(0, -1).join(', ')} and ${b[b.length - 1]}`;
