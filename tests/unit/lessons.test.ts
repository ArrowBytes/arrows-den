import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRILLS, GHOST } from '../../src/lessons/drills';
import { LESSONS } from '../../src/lessons/lessons';
import { solveSetup, toBalls } from '../../src/lessons/judge';
import { isQuestion, type Setup } from '../../src/lessons/types';
import { isLegalSpot } from '../../src/state/layouts';
import { P, T } from '../helpers';

const log = process.env.LESSON_LOG;
if (log) writeFileSync(log, '');

export function check(name: string, s: Setup): void {
  const balls = toBalls(s, T, P);
  for (const b of balls)
    expect(isLegalSpot(b.x, b.y, b.id, balls, T, P), `${name}: ball ${b.id} position`).toBe(true);
  const t0 = performance.now();
  const q = solveSetup(s, T, P, 'standard');
  if (log)
    appendFileSync(
      log,
      `${name}: ${q ? `speed ${q.speed.toFixed(2)} (${s.ideal.speed}) b ${q.b.toFixed(2)} (${s.ideal.b ?? 0}) aim ${((q.aim * 180) / Math.PI).toFixed(1)}` : 'NO SOLUTION'} ${(performance.now() - t0).toFixed(0)} ms\n`,
    );
  if (!log) expect(q, `${name} has no solution`).not.toBeNull();
}

describe('lessons', () => {
  it('covers the 22 subjects with sane questions', () => {
    expect(LESSONS).toHaveLength(22);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(22);
    for (const l of LESSONS) {
      expect(l.pass).toBeLessThanOrEqual(l.tests.length);
      for (const q of l.tests) if (isQuestion(q)) expect(q.options[q.answer]).toBeTruthy();
    }
  });
  for (const l of LESSONS)
    it.concurrent(`${l.title}: every shot can be made`, () => {
      check(`${l.id} demo`, l.demo);
      check(`${l.id} guided`, l.guided);
      l.tests.forEach((q, i) => !isQuestion(q) && check(`${l.id} ${i + 1}`, q));
    });
});

describe('drills', () => {
  it('has all thirteen, each with three levels', () => {
    expect(DRILLS).toHaveLength(13);
    for (const d of DRILLS) expect(d.levels).toHaveLength(3);
  });
  for (const d of DRILLS.filter((q) => q.id !== GHOST))
    for (const [k, l] of d.levels.entries())
      it.concurrent(`${d.title}, ${l.name}: every shot can be made`, () =>
        l.setups.forEach((s, i) => check(`${d.id} L${k + 1} ${i + 1}`, s)),
      );
});
