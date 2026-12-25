import { describe, expect, it } from 'vitest';
import { simulate, cueSpeedFor } from '../../src/physics';
import {
  applyEightBall,
  applyNineBall,
  decideEightBall,
  decideNineBall,
  eightBallRack,
  extractFacts,
  groupOf,
  legalTargets,
  newEightBall,
  newNineBall,
  nineBallRack,
  spotBall,
  type EightBallState,
  type NineBallState,
  type ShotFacts,
} from '../../src/rules';
import { P, shot, T } from '../helpers';

const facts = (o: Partial<ShotFacts> = {}): ShotFacts => ({
  firstHit: 1,
  pocketed: [],
  scratch: false,
  cueOff: false,
  off: [],
  railAfterContact: true,
  objectRails: 5,
  breakPoints: 4,
  doubleHit: false,
  scoop: false,
  miscue: false,
  crossedHeadFirst: true,
  firstHitBehindHead: false,
  ...o,
});
const pot = (...b: number[]): ShotFacts['pocketed'] => b.map((ball) => ({ ball, pocket: 0 }));
const nine = (o: Partial<NineBallState> = {}): NineBallState => ({
  ...newNineBall(2),
  phase: 'play',
  ballInHand: 'none',
  ...o,
});
const eight = (o: Partial<EightBallState> = {}): EightBallState => ({
  ...newEightBall(2),
  phase: 'play',
  ballInHand: 'none',
  ...o,
});

describe('racks', () => {
  it('9-ball: 1 at the apex on the foot spot, 9 in the centre, no overlap, repeatable', () => {
    for (let seed = 0; seed < 50; seed++) {
      const r = nineBallRack(T, P, seed, 'one-on-spot');
      expect(r.map((b) => b.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(r[0]!.id).toBe(1);
      expect(r[0]!.x).toBeCloseTo(T.footX, 3);
      const n = r.find((b) => b.id === 9)!;
      expect(Math.abs(n.y)).toBeLessThan(2e-4);
      expect(n.x - r[0]!.x).toBeCloseTo(2 * P.R * Math.sqrt(3), 3);
      for (const a of r)
        for (const b of r)
          if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * P.R);
      expect(nineBallRack(T, P, seed, 'one-on-spot')).toEqual(r);
    }
    const wpa = nineBallRack(T, P, 1, 'nine-on-spot').find((b) => b.id === 9)!;
    expect(wpa.x).toBeCloseTo(T.footX, 3);
  });
  it('8-ball: 8 in the middle, one of each group in the back corners', () => {
    for (let seed = 0; seed < 50; seed++) {
      const r = eightBallRack(T, P, seed);
      expect(r).toHaveLength(15);
      expect(r[4]!.id).toBe(8);
      expect(groupOf(r[10]!.id)).not.toBe(groupOf(r[14]!.id));
    }
  });
  it('spots on the foot spot, or directly behind whatever blocks it', () => {
    expect(spotBall(9, [], T, P)).toEqual({ id: 9, x: T.footX, y: 0 });
    const s = spotBall(9, [{ id: 3, x: T.footX, y: 0 }], T, P);
    expect(s.x).toBeCloseTo(T.footX + 2 * P.R, 5);
    const cue = spotBall(9, [{ id: 0, x: T.footX, y: 0 }], T, P);
    expect(cue.x - T.footX - 2 * P.R).toBeGreaterThan(9e-4);
  });
});

describe('9-ball', () => {
  it('requires the lowest ball first', () => {
    const o = applyNineBall(nine({ onTable: [3, 5, 9] }), facts({ firstHit: 5 }));
    expect(o.foul?.code).toBe('wrong-ball');
    expect(o.foul?.text).toContain('the 3');
    expect(o.state.current).toBe(1);
    expect(o.state.ballInHand).toBe('table');
  });
  it('a combination on the 9 wins; the 9 on a foul is spotted', () => {
    expect(
      applyNineBall(nine({ onTable: [3, 5, 9] }), facts({ firstHit: 3, pocketed: pot(9) })).state.winner,
    ).toBe(0);
    const o = applyNineBall(
      nine({ onTable: [3, 5, 9] }),
      facts({ firstHit: 3, pocketed: pot(9), scratch: true }),
    );
    expect(o.spot).toEqual([9]);
    expect(o.state.winner).toBeNull();
    expect(o.state.onTable).toContain(9);
  });
  it('other balls pocketed on a foul stay down', () => {
    const o = applyNineBall(
      nine({ onTable: [3, 5, 9] }),
      facts({ firstHit: 3, pocketed: pot(3), scratch: true }),
    );
    expect(o.spot).toEqual([]);
    expect(o.state.onTable).toEqual([5, 9]);
  });
  it('no rail after contact is a foul unless a ball drops', () => {
    expect(applyNineBall(nine(), facts({ railAfterContact: false })).foul?.code).toBe('no-rail');
  });
  it('three consecutive fouls lose the rack; a legal shot resets the count', () => {
    let s = nine({ fouls: [2, 0] });
    expect(applyNineBall(s, facts({ scratch: true })).state.winner).toBe(1);
    s = applyNineBall(s, facts()).state;
    expect(s.fouls[0]).toBe(0);
    expect(applyNineBall(nine({ fouls: [1, 0] }), facts({ scratch: true })).message).toContain('two fouls');
  });
  it('break: four rails or a pocketed ball, then the three-ball rule', () => {
    const b = newNineBall(2);
    expect(applyNineBall(b, facts({ objectRails: 3 })).foul?.code).toBe('weak-break');
    const ill = applyNineBall(b, facts({ breakPoints: 2, pocketed: pot(9) }));
    expect(ill.state.decision?.kind).toBe('illegal-break');
    expect(ill.spot).toEqual([9]);
    const back = decideNineBall(ill.state, 'pass').state;
    expect(back.current).toBe(0);
    expect(back.canPushOut).toBe(true);
    expect(decideNineBall(ill.state, 'accept').state.canPushOut).toBe(false);
    expect(applyNineBall(b, facts({ pocketed: pot(9) })).state.winner).toBe(0);
  });
  it('push-out suspends wrong-ball and no-rail, then the opponent chooses', () => {
    const after = applyNineBall(newNineBall(2), facts({ pocketed: pot(4) })).state;
    expect(after.canPushOut).toBe(true);
    const o = applyNineBall({ ...after, pushOut: true }, facts({ firstHit: null, railAfterContact: false }));
    expect(o.foul).toBeNull();
    expect(o.state.decision?.kind).toBe('push');
    expect(decideNineBall(o.state, 'pass').state.current).toBe(0);
    expect(decideNineBall(o.state, 'take').state.current).toBe(1);
    expect(applyNineBall({ ...after, pushOut: true }, facts({ scratch: true })).foul?.code).toBe('scratch');
  });
});

describe('8-ball', () => {
  const g: ['solids', 'stripes'] = ['solids', 'stripes'];
  it('stays open after the break and assigns groups on a called ball', () => {
    const b = applyEightBall(newEightBall(2), facts({ pocketed: pot(3) }));
    expect(b.state.groups).toBeNull();
    expect(b.state.current).toBe(0);
    const o = applyEightBall(
      { ...b.state, call: { ball: 10, pocket: 0 } },
      facts({ firstHit: 10, pocketed: pot(10) }),
    );
    expect(o.state.groups).toEqual(['stripes', 'solids']);
    expect(o.state.current).toBe(0);
  });
  it('an uncalled ball ends the turn', () => {
    const o = applyEightBall(
      eight({ call: { ball: 2, pocket: 1 } }),
      facts({ firstHit: 2, pocketed: pot(2) }),
    );
    expect(o.state.groups).toBeNull();
    expect(o.state.current).toBe(1);
  });
  it('hitting the 8 first on an open table is a foul', () => {
    expect(applyEightBall(eight({ call: 'safety' }), facts({ firstHit: 8 })).foul?.code).toBe('wrong-ball');
  });
  it('only targets your group until it is cleared, then the 8', () => {
    expect(legalTargets(eight({ groups: g, onTable: [2, 9, 8] }))).toEqual([2]);
    expect(legalTargets(eight({ groups: g, onTable: [9, 8] }))).toEqual([8]);
  });
  it('wins on a called 8, loses on every illegal 8', () => {
    const on = eight({ groups: g, onTable: [8, 9], call: { ball: 8, pocket: 0 } });
    expect(applyEightBall(on, facts({ firstHit: 8, pocketed: pot(8) })).state.winner).toBe(0);
    expect(applyEightBall(on, facts({ firstHit: 8, pocketed: pot(8), scratch: true })).state.winner).toBe(1);
    expect(applyEightBall(on, facts({ firstHit: 8, pocketed: [{ ball: 8, pocket: 3 }] })).state.winner).toBe(
      1,
    );
    expect(applyEightBall(on, facts({ firstHit: 8, off: [8] })).state.winner).toBe(1);
    const early = eight({ groups: g, onTable: [2, 8, 9], call: { ball: 2, pocket: 0 } });
    expect(applyEightBall(early, facts({ firstHit: 2, pocketed: pot(2, 8) })).state.winner).toBe(1);
  });
  it('gives the right choices after each kind of break', () => {
    const ids = (f: ShotFacts): string[] =>
      applyEightBall(newEightBall(2), f).state.decision?.options.map((o) => o.id) ?? [];
    expect(ids(facts({ objectRails: 3 }))).toEqual(['accept', 'rebreak', 'rebreak-same']);
    expect(ids(facts({ pocketed: pot(8) }))).toEqual(['accept', 'rebreak']);
    expect(ids(facts({ pocketed: pot(8), scratch: true }))).toEqual(['spot-kitchen', 'rebreak']);
    expect(ids(facts({ off: [4] }))).toEqual(['accept', 'kitchen']);
    const s = applyEightBall(newEightBall(2), facts({ scratch: true })).state;
    expect(s.ballInHand).toBe('kitchen');
    const same = decideEightBall(
      applyEightBall(newEightBall(2), facts({ objectRails: 1 })).state,
      'rebreak-same',
    );
    expect(same.action).toBe('rerack');
    expect(same.state.current).toBe(0);
  });
  it('from behind the head string the cue ball must cross it first', () => {
    const o = applyEightBall(
      eight({ ballInHand: 'kitchen', call: 'safety' }),
      facts({ firstHitBehindHead: true, crossedHeadFirst: false }),
    );
    expect(o.foul?.code).toBe('kitchen');
  });
});

describe('facts from real simulations', () => {
  const run = (balls: { id: number; x: number; y: number }[], o: Parameters<typeof shot>[0]) => {
    const r = simulate(balls, shot(o), T, P, { record: true });
    return extractFacts(balls, r, T, P);
  };
  it('a ball nudged along a rail it was frozen to has not been driven to that rail', () => {
    const y = T.halfW - T.reach;
    const f = run(
      [
        { id: 0, x: 0.2, y: y - 0.2 },
        { id: 1, x: 0.2, y },
      ],
      { aim: Math.PI / 2, ball: 0.55 },
    );
    expect(f.firstHit).toBe(1);
    expect(f.railAfterContact).toBe(false);
  });
  it('a full break of either rack is legal', () => {
    for (const rack of [nineBallRack(T, P, 3, 'one-on-spot'), eightBallRack(T, P, 3)]) {
      const balls = [{ id: 0, x: T.headX, y: 0.1 }, ...rack];
      const f = extractFacts(
        balls,
        simulate(
          balls,
          {
            ...shot({ cue: 'break', aim: Math.atan2(-0.1, T.footX - T.headX) }),
            speed: cueSpeedFor(9, 'break', P),
          },
          T,
          P,
          { record: true },
        ),
        T,
        P,
      );
      expect(f.objectRails).toBeGreaterThanOrEqual(4);
      expect(f.firstHit).toBe(rack[0]!.id);
    }
  });
});
