import { z } from './zod';
import { create } from 'zustand';
import type { ShotAnalysis } from '../coach/analysis';
import { onAnalysis } from './assist';
import { load, save } from './storage';
import type { Session, ShotRecord } from './session';
import { world } from './settings';

export const SHOT_KINDS = ['pot', 'rail', 'bank', 'kick', 'combination', 'jump'] as const;
export type RecordedKind = (typeof SHOT_KINDS)[number];

const num = z.number().finite();
const ShotSchema = z.object({
  t: num,
  kind: z.enum(SHOT_KINDS),
  made: z.boolean(),
  /** Degrees; null when no direct line existed. */
  cut: num.nullable(),
  /** Cue ball to object ball and object ball to pocket, metres. */
  dc: num,
  do: num,
  pocket: z.number().int().min(0).max(5),
  /** Signed aim error in degrees, positive to the left. */
  err: num.nullable(),
  /** Positive: hit too thick. */
  thick: num.nullable(),
  pos: z.enum(['good', 'poor']).nullable(),
});
export type SavedShot = z.infer<typeof ShotSchema>;
export const ProgressSchema = z.object({
  version: z.literal(1),
  shots: z.array(ShotSchema).max(4000),
  lessons: z.record(z.string().max(40), z.object({ passed: z.boolean(), best: num, of: num, at: num })),
  drills: z.record(z.string().max(60), z.object({ best: num, of: num, plays: num, at: num })),
});
export type Progress = z.infer<typeof ProgressSchema>;
export const EMPTY: Progress = { version: 1, shots: [], lessons: {}, drills: {} };
const KEEP = 3000;

export const useProgress = create<Progress>(() => load('progress', ProgressSchema, EMPTY));
const persist = (): void => save('progress', ProgressSchema.parse(useProgress.getState()));

export function recordShot(a: ShotAnalysis, rec: ShotRecord): void {
  if (!rec.target || a.potted === null || a.cueDistance === null || a.objectDistance === null) return;
  const { target, result, start, shot } = rec;
  const { p, table } = world();
  const ob = start.find((b) => b.id === target.ball)!;
  const first = result.events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0));
  const before = (id: number, t: number): boolean =>
    result.events.some((e) => e.type === 'cushion' && e.ball === id && e.part === 'nose' && e.t < t);
  const drop = result.events.find((e) => e.type === 'pocket' && e.ball === target.ball)?.t ?? 0;
  const nearRail = Math.min(table.halfL - Math.abs(ob.x), table.halfW - Math.abs(ob.y)) < p.R * 1.6;
  const kind: RecordedKind =
    rec.facts.firstHit !== null && rec.facts.firstHit !== target.ball
      ? 'combination'
      : first && before(0, first.t)
        ? 'kick'
        : shot.elevation > 0.5 && shot.cue === 'jump'
          ? 'jump'
          : drop && before(target.ball, drop) && a.cutDeg === null
            ? 'bank'
            : nearRail
              ? 'rail'
              : 'pot';
  const s: SavedShot = {
    t: Date.now(),
    kind,
    made: a.potted,
    cut: a.cutDeg,
    dc: a.cueDistance,
    do: a.objectDistance,
    pocket: target.pocket,
    err: a.errorDeg !== null && Math.abs(a.errorDeg) < 12 ? a.errorDeg : null,
    thick: a.thickDeg,
    pos: a.position,
  };
  useProgress.setState((q) => ({ shots: [...q.shots, s].slice(-KEEP) }));
  persist();
}
export const startProgress = (): (() => void) =>
  onAnalysis((a: ShotAnalysis, s: Session) => s.last && recordShot(a, s.last));

export function saveLesson(id: string, best: number, of: number, passed: boolean): void {
  const old = useProgress.getState().lessons[id];
  useProgress.setState((q) => ({
    lessons: {
      ...q.lessons,
      [id]: { passed: passed || !!old?.passed, best: Math.max(best, old?.best ?? 0), of, at: Date.now() },
    },
  }));
  persist();
}
/** Returns true for a new personal best. */
export function saveDrill(key: string, score: number, of: number): boolean {
  const old = useProgress.getState().drills[key];
  useProgress.setState((q) => ({
    drills: {
      ...q.drills,
      [key]: { best: Math.max(score, old?.best ?? 0), of, plays: (old?.plays ?? 0) + 1, at: Date.now() },
    },
  }));
  persist();
  return score > 0 && score > (old?.best ?? 0);
}

export const exportProgress = (): string =>
  JSON.stringify(ProgressSchema.parse(useProgress.getState()), null, 1);
export function importProgress(text: string): string | null {
  try {
    const r = ProgressSchema.safeParse(JSON.parse(text));
    if (!r.success) return 'That file is not a Low Light Billiards progress file.';
    useProgress.setState(r.data);
    persist();
    return null;
  } catch {
    return 'That file could not be read as JSON.';
  }
}
export function clearProgress(): void {
  useProgress.setState(EMPTY);
  persist();
}

// ---- summaries -----------------------------------------------------------------------------------

export interface Bucket {
  label: string;
  made: number;
  n: number;
}
const group = (
  shots: readonly SavedShot[],
  buckets: readonly [string, (s: SavedShot) => boolean][],
): Bucket[] =>
  buckets.map(([label, f]) => {
    const l = shots.filter(f);
    return { label, n: l.length, made: l.filter((s) => s.made).length };
  });
const inRange = (v: number | null, lo: number, hi: number): boolean => v !== null && v >= lo && v < hi;

export interface Summary {
  n: number;
  made: number;
  byCut: Bucket[];
  byDistance: Bucket[];
  byPocket: Bucket[];
  byKind: Bucket[];
  /** Mean size of the aim error, and mean signed errors. */
  error: number | null;
  sideBias: number | null;
  thickBias: number | null;
  position: Bucket;
}

export function summarise(shots: readonly SavedShot[], pocketNames: readonly string[]): Summary {
  const mean = (v: number[]): number | null => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const errs = shots.flatMap((s) => (s.err === null ? [] : [s.err]));
  const pos = shots.filter((s) => s.pos !== null);
  return {
    n: shots.length,
    made: shots.filter((s) => s.made).length,
    byCut: group(shots, [
      ['Straight, 0–10°', (s) => inRange(s.cut, 0, 10)],
      ['10–25°', (s) => inRange(s.cut, 10, 25)],
      ['25–40°', (s) => inRange(s.cut, 25, 40)],
      ['40–55°', (s) => inRange(s.cut, 40, 55)],
      ['Over 55°', (s) => inRange(s.cut, 55, 91)],
    ]),
    byDistance: group(shots, [
      ['Short, under 0.9 m', (s) => s.dc + s.do < 0.9],
      ['Medium, 0.9–1.6 m', (s) => inRange(s.dc + s.do, 0.9, 1.6)],
      ['Long, over 1.6 m', (s) => s.dc + s.do >= 1.6],
    ]),
    byPocket: group(
      shots,
      pocketNames.map((l, i) => [l, (s: SavedShot) => s.pocket === i]),
    ),
    byKind: group(
      shots,
      SHOT_KINDS.map((k) => [
        {
          pot: 'Direct pots',
          rail: 'Off the rail',
          bank: 'Banks',
          kick: 'Kicks',
          combination: 'Combinations',
          jump: 'Jumps',
        }[k],
        (s: SavedShot) => s.kind === k,
      ]),
    ),
    error: mean(errs.map(Math.abs)),
    sideBias: mean(errs),
    thickBias: mean(shots.flatMap((s) => (s.thick === null || (s.cut ?? 0) < 8 ? [] : [s.thick]))),
    position: { label: 'Position', n: pos.length, made: pos.filter((s) => s.pos === 'good').length },
  };
}

/** The drill that addresses the weakest measured area, with the reason. */
export function suggestDrill(
  s: Summary,
  drills: Progress['drills'],
): { drill: string; level: number; why: string } {
  const level = (id: string): number => {
    for (const k of [0, 1]) {
      const b = drills[`${id}:${k}`];
      if (!b || b.best / b.of < 0.7) return k;
    }
    return 2;
  };
  const pick = (drill: string, why: string) => ({ drill, level: level(drill), why });
  if (s.n < 15)
    return pick('straight-in', 'Start here. After about 15 shots the suggestions follow your own results.');
  const rate = (b: Bucket): number => b.made / b.n;
  const weak: { gap: number; drill: string; why: string }[] = [];
  const add = (b: Bucket, par: number, drill: string, why: string): void => {
    if (b.n >= 6)
      weak.push({ gap: par - rate(b), drill, why: `${why}: ${Math.round(rate(b) * 100)}% of ${b.n}.` });
  };
  add(s.byCut[0]!, 0.85, 'straight-in', 'Straight shots are going in less than they should');
  add(s.byCut[2]!, 0.7, 'cut-ladder', 'Medium cuts need work');
  add(s.byCut[3]!, 0.55, 'cut-ladder', 'Thin cuts are costing you');
  add(s.byDistance[2]!, 0.55, 'straight-in', 'Long shots are missing');
  add(s.byKind[1]!, 0.6, 'rail-shots', 'Balls near the rail are missing');
  add(s.byKind[2]!, 0.35, 'banks', 'Banks are missing');
  add(s.position, 0.7, 'stop-follow-draw', 'The pots go in, but position is letting you down');
  weak.sort((a, b) => b.gap - a.gap);
  const w = weak[0];
  if (w && w.gap > 0) return pick(w.drill, w.why);
  if (s.thickBias !== null && Math.abs(s.thickBias) > 2)
    return pick('cut-ladder', `You hit cuts too ${s.thickBias > 0 ? 'thick' : 'thin'} on average.`);
  return pick('wagon-wheel', 'Your potting is solid. Sharpen where the cue ball goes.');
}
