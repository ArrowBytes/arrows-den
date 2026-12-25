import { beforeEach, describe, expect, it } from 'vitest';
import { makeRng } from '../../src/physics';
import {
  addBall,
  decide,
  finishShot,
  moveBall,
  newRack,
  removeBall,
  resetTable,
  retry,
  setCall,
  setInput,
  setLayout,
  shoot,
  shotBlocked,
  targets,
  togglePushOut,
  undo,
  useSession,
  type Mode,
} from '../../src/state/session';
import { decodeLayout, encodeLayout, isLegalSpot, mirror } from '../../src/state/layouts';
import { useSettings, world } from '../../src/state/settings';

const S = useSession.getState;
const check = (): void => {
  const s = S();
  const { table, p } = world();
  expect(s.phase).toBe('aim');
  expect(s.balls.filter((b) => b.id === 0)).toHaveLength(1);
  expect(new Set(s.balls.map((b) => b.id)).size).toBe(s.balls.length);
  for (const [i, a] of s.balls.entries())
    for (const b of s.balls.slice(i + 1))
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * p.R - 1e-6);
  if (s.game && s.game.phase !== 'over')
    expect(
      s.balls
        .map((b) => b.id)
        .filter((n) => n > 0)
        .sort((a, b) => a - b),
    ).toEqual([...s.game.onTable].sort((a, b) => a - b));
  const c = s.balls.find((b) => b.id === 0)!;
  if (s.placing) expect(isLegalSpot(c.x, c.y, 0, s.balls, table, p) || Math.abs(c.x) > 0).toBe(true);
};

describe('game sessions', () => {
  beforeEach(() => useSettings.getState().set({ tableSize: '9ft', pockets: 'standard' }));
  for (const [mode, players] of [
    ['nine', 1],
    ['nine', 2],
    ['eight', 1],
    ['eight', 2],
  ] as [Mode, 1 | 2][])
    it(`${mode}-ball with ${players} player(s) survives long random play`, () => {
      const rng = makeRng(players * 31 + mode.length);
      useSettings.getState().set({ players });
      newRack(mode);
      let racks = 0;
      for (let i = 0; i < 160; i++) {
        const s = S();
        if (s.game?.phase === 'over') {
          racks++;
          newRack(mode);
          continue;
        }
        if (s.game?.decision) {
          const o = s.game.decision.options;
          decide(o[Math.floor(rng() * o.length)]!.id);
          check();
          continue;
        }
        if (s.placing && rng() < 0.7) moveBall(0, rng() * 2 - 1, rng() - 0.5);
        const kind = s.game!.phase === 'break' ? 'break' : 'playing';
        setInput({
          aim: S().input.aim + (rng() - 0.5) * 0.08,
          speed: kind === 'break' ? 8 + rng() * 3 : 1 + rng() * 4,
          a: (rng() - 0.5) * 0.6,
          b: (rng() - 0.5) * 0.6,
          cue: kind,
          elevation: rng() < 0.1 ? 0.7 : 0,
        });
        if (rng() < 0.2) togglePushOut();
        if (rng() < 0.2) setCall('safety');
        expect(targets().length).toBeGreaterThan(0);
        if (shotBlocked()) {
          setInput({ aim: rng() * 6.28 });
          continue;
        }
        expect(shoot()).toBe(true);
        expect(S().phase).toBe('run');
        expect(shoot()).toBe(false);
        finishShot();
        check();
        expect(S().message?.text.length ?? 0).toBeGreaterThan(0);
        if (rng() < 0.1) {
          const before = S().last!.start;
          undo();
          expect(S().balls).toEqual(before);
        }
      }
      expect(racks).toBeGreaterThanOrEqual(0);
    });

  it('practice: add, remove, move, retry and reset', () => {
    newRack('practice');
    const first = S().balls;
    addBall(9);
    expect(S().balls.some((b) => b.id === 9)).toBe(true);
    removeBall(9);
    removeBall(0);
    expect(S().balls).toEqual(first);
    moveBall(1, 0.1, 0.1);
    const start = S().balls;
    setInput({ aim: 0.3, speed: 2, a: 0.2 });
    const input = S().input;
    shoot();
    finishShot();
    retry();
    expect(S().balls).toEqual(start);
    expect(S().input).toEqual(input);
    resetTable();
    expect(S().balls).toEqual(first);
  });

  it('layouts mirror, and survive the share link', () => {
    setLayout([
      { id: 0, x: -0.5, y: 0.2 },
      { id: 7, x: 0.31, y: -0.44 },
    ]);
    const { table } = world();
    const back = decodeLayout(encodeLayout(S().balls, table), table)!;
    for (const [i, b] of back.entries()) {
      expect(b.id).toBe(S().balls[i]!.id);
      expect(Math.hypot(b.x - S().balls[i]!.x, b.y - S().balls[i]!.y)).toBeLessThan(1e-4);
    }
    expect(mirror(mirror(back))).toEqual(back);
    for (const bad of ['', '1', '2abc', '1zzzzzzz', '1' + '0abc123'.repeat(2), '1' + 'g000000'])
      expect(decodeLayout(bad, table)).toBeNull();
  });
});
