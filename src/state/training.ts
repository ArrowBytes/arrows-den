import { create } from 'zustand';
import type { ShotAnalysis } from '../coach/analysis';
import { DRILLS, GHOST } from '../lessons/drills';
import { judge, toBalls, unit, type Solved, type Verdict } from '../lessons/judge';
import { LESSONS } from '../lessons/lessons';
import { isQuestion, type Question, type Setup } from '../lessons/types';
import type { Zone } from '../scene/overlay';
import { lightWorker } from '../workers/client';
import { onAnalysis } from './assist';
import { saveDrill, saveLesson } from './progress';
import {
  cueBall,
  demonstrate,
  newRack,
  setLayout,
  setLeaveHook,
  setShotHook,
  useSession,
  type ShotRecord,
} from './session';
import { AID_KEYS, PRESETS, useAidOverride, useSettings, world, type Aids } from './settings';

export type Stage = 'read' | 'guided' | 'test' | 'drill' | 'done';
interface Training {
  kind: 'lesson' | 'drill' | null;
  id: string;
  level: number;
  stage: Stage;
  /** Position in the lesson's tests or the drill's shots. */
  i: number;
  results: { pass: boolean; points: number }[];
  verdict: Verdict | null;
  review: ShotAnalysis | null;
  /** Chosen option of the current question. */
  chosen: number | null;
  /** Balls made in the current run-out. */
  run: number;
  /** Shots taken in the current attempt. */
  shots: number;
  record: boolean;
  solving: boolean;
  zones: Zone[];
}
const OFF: Training = {
  kind: null,
  id: '',
  level: 0,
  stage: 'read',
  i: 0,
  results: [],
  verdict: null,
  review: null,
  chosen: null,
  run: 0,
  shots: 0,
  record: false,
  solving: false,
  zones: [],
};
export const useTraining = create<Training>(() => OFF);
const get = useTraining.getState;
const set = useTraining.setState;

// Some lessons and drills share an id, so the kind decides.
export const lessonOf = (q = get()) => (q.kind === 'lesson' ? LESSONS.find((l) => l.id === q.id) : undefined);
export const drillOf = (q = get()) => (q.kind === 'drill' ? DRILLS.find((d) => d.id === q.id) : undefined);

export function currentItem(q = get()): Setup | Question | null {
  if (q.kind === 'drill') return drillOf(q)?.levels[q.level]?.setups[q.i] ?? null;
  const l = lessonOf(q);
  if (!l) return null;
  if (q.stage === 'read') return l.demo;
  if (q.stage === 'guided') return l.guided;
  return l.tests[q.i] ?? null;
}
const setupNow = (): Setup | null => {
  const s = currentItem();
  return s && !isQuestion(s) ? s : null;
};

const guidedAids = (): Aids => {
  const extra = lessonOf()?.aids ?? [];
  return Object.fromEntries(AID_KEYS.map((k) => [k, PRESETS.full[k] || extra.includes(k)])) as Aids;
};

const solutions = new Map<string, Solved | null>();
async function solve(s: Setup): Promise<Solved | null> {
  const { p, table } = world();
  const { shaft } = useSettings.getState();
  const key = JSON.stringify([
    s.balls,
    s.goal,
    s.ideal,
    s.near,
    shaft,
    table.L,
    p.muRoll,
    p.eCushion,
    p.muBallA,
    useSettings.getState().pockets,
  ]);
  if (!solutions.has(key)) solutions.set(key, await lightWorker().solve(s, table, p, shaft));
  return solutions.get(key)!;
}

/** Put the current shot on the table. */
function lay(): void {
  const q = get();
  const s = setupNow();
  if (!s) {
    // A question: the table only rests behind it.
    useSession.setState({ hold: 'Answer the question first.', asked: null });
    set({ verdict: null, review: null, chosen: null, zones: [] });
    // Guides on the table behind would give the answer away.
    useAidOverride.setState({ value: { preset: 'none', aids: PRESETS.none } });
    return;
  }
  const { p, table } = world();
  const u = unit(table);
  const guided = q.stage === 'guided' || q.stage === 'read';
  const cue = s.ideal.cue ?? 'playing';
  const set0 = guided || cue === 'break';
  setLayout(
    toBalls(s, table, p),
    {
      cue,
      speed: set0 ? s.ideal.speed : 2.2,
      a: guided ? (s.ideal.a ?? 0) : 0,
      b: guided ? (s.ideal.b ?? 0) : 0,
      elevation: guided ? ((s.ideal.elevation ?? 0) * Math.PI) / 180 : 0,
    },
    true,
  );
  if (s.near !== undefined && s.goal.rails && s.goal.rails[0] > 0)
    useSession.setState((o) => ({ input: { ...o.input, aim: ((s.near! + 6) * Math.PI) / 180 } }));
  const { pot } = s.goal;
  useSession.setState({
    asked: pot?.pocket !== undefined && !s.goal.run ? { ball: pot.ball, pocket: pot.pocket } : null,
    hold: q.stage === 'read' ? 'Read the page, then press Try it.' : null,
  });
  const c = s.goal.cueIn;
  set({
    verdict: null,
    review: null,
    chosen: null,
    run: 0,
    shots: 0,
    zones: c
      ? [
          {
            x: c.x * u,
            y: c.y * u,
            ...(c.r !== undefined ? { r: c.r * u } : { w: (c.w ?? 1) * u, h: (c.h ?? 1) * u }),
          },
        ]
      : [],
  });
  useAidOverride.setState({
    value:
      q.kind === 'drill'
        ? null
        : guided
          ? { preset: 'custom', aids: guidedAids() }
          : { preset: 'reveal', aids: PRESETS.none },
  });
  if (q.stage === 'guided')
    void solve(s).then((k) => {
      if (k && get().stage === 'guided' && setupNow() === s && !get().verdict)
        useSession.setState({ idealAim: k.aim });
    });
}

export function startLesson(id: string): void {
  set({ ...OFF, kind: 'lesson', id });
  useSession.setState({ panel: 'none' });
  begin();
  lay();
}
export function startDrill(id: string, level: number): void {
  set({ ...OFF, kind: 'drill', id, level, stage: 'drill' });
  useSession.setState({ panel: 'none' });
  begin();
  lay();
}

export function goStage(stage: Stage): void {
  if (useSession.getState().phase !== 'aim') return;
  set({ stage, i: 0, results: [], verdict: null, record: false });
  if (stage !== 'done') lay();
}

/** Watch the current shot played properly. */
export async function showDemo(): Promise<void> {
  const s = setupNow();
  if (!s || get().solving || useSession.getState().phase !== 'aim') return;
  clearTimeout(moving);
  set({ solving: true });
  try {
    const k = await solve(s);
    if (setupNow() !== s) return;
    const { p, table } = world();
    if (k) demonstrate(k, toBalls(s, table, p));
    else
      useSession.setState({
        message: {
          text: 'With these table settings this shot has no clean solution. Put cloth and cushions back to default to see it.',
          tone: 'info',
        },
      });
  } finally {
    set({ solving: false });
  }
}

export function answer(k: number): void {
  const q = currentItem();
  if (!q || !isQuestion(q) || get().chosen !== null) return;
  const pass = k === q.answer;
  set((s) => ({
    chosen: k,
    results: [...s.results, { pass, points: pass ? 10 : 0 }],
    verdict: { pass, points: pass ? 10 : 0, note: pass ? 'Right.' : 'Not quite.', goesOn: false },
  }));
}

export function again(): void {
  lay();
}

export function next(): void {
  const q = get();
  if (useSession.getState().phase !== 'aim') return;
  if (q.stage === 'read') return goStage('guided');
  if (q.stage === 'guided') return goStage('test');
  const total = q.kind === 'drill' ? drillOf()!.levels[q.level]!.setups.length : lessonOf()!.tests.length;
  if (q.i + 1 < total) {
    set({ i: q.i + 1 });
    lay();
    return;
  }
  finish();
}

/** Shots, points or balls: whichever the drill counts. */
export function score(q = get()): { got: number; of: number } {
  if (q.kind === 'lesson')
    return { got: q.results.filter((r) => r.pass).length, of: lessonOf(q)?.tests.length ?? 0 };
  const l = drillOf(q)?.levels[q.level];
  const first = l?.setups[0];
  if (!l || !first) return { got: 0, of: 0 };
  if (first.goal.run) return { got: q.run, of: first.balls.length - 1 };
  if (first.goal.near) return { got: q.results.reduce((a, r) => a + r.points, 0), of: 10 * l.setups.length };
  return { got: q.results.filter((r) => r.pass).length, of: l.setups.length };
}

function finish(): void {
  const q = get();
  const { got, of } = score();
  let record = false;
  if (q.kind === 'lesson') saveLesson(q.id, got, of, got >= lessonOf()!.pass);
  else record = saveDrill(`${q.id}:${q.level}`, got, of);
  set({ stage: 'done', record, zones: [] });
  useSession.setState({ hold: 'Finished. Choose what to do next.', asked: null, idealAim: null });
}

function onShot(r: ShotRecord): boolean {
  const q = get();
  const s = setupNow();
  if (!s || !q.kind) return false;
  const { p, table } = world();
  let v = judge(s.goal, r.start, r.shot, r.result, table, p);
  const pocketed = r.facts.pocketed.length;
  if (s.goal.run) {
    if (q.id === GHOST && q.shots === 0) {
      // The break: whatever drops counts, then ball in hand.
      const done = r.facts.pocketed.some((b) => b.ball === 9) && !r.facts.scratch;
      v = done
        ? { pass: true, points: 10, note: 'The 9 on the break. You win.', goesOn: false }
        : {
            pass: false,
            points: 0,
            note: pocketed ? `${pocketed} down on the break. Ball in hand.` : 'Ball in hand anywhere.',
            goesOn: true,
          };
      useSession.setState((o) => ({
        placing: !done,
        input: { ...o.input, cue: 'playing', speed: 2.2, a: 0, b: 0, elevation: 0 },
      }));
    }
    const counts = v.goesOn || v.pass;
    const of = s.balls.length - 1;
    set({ run: v.pass ? of : counts ? q.run + pocketed : q.run, shots: q.shots + 1 });
  }
  set({ verdict: v, review: null });
  if (!v.goesOn) {
    if (q.stage !== 'guided') set((o) => ({ results: [...o.results, { pass: v.pass, points: v.points }] }));
    useSession.setState({
      hold: q.stage === 'guided' ? 'Press Continue or Try again.' : 'Press Next for the next one.',
    });
    const { pot } = s.goal;
    const potted =
      pot &&
      !r.facts.scratch &&
      r.facts.pocketed.some((b) => b.ball === pot.ball && (pot.pocket ?? b.pocket) === b.pocket);
    if (q.stage === 'drill' && (v.pass || potted)) moveOn(v);
  }
  return false;
}

/** How long the result stays up before a drill moves on: a clean shot, and a pot that missed its other target. */
export const MOVE_ON = { pass: 1000, pot: 2400 };
let moving = 0;
/** After a pot the drill carries on by itself. Anything the player does in the meantime calls it off. */
function moveOn(v: Verdict): void {
  clearTimeout(moving);
  moving = window.setTimeout(
    () => {
      const s = useSession.getState();
      if (get().verdict === v && get().stage === 'drill' && s.phase === 'aim' && s.panel === 'none') next();
    },
    v.pass ? MOVE_ON.pass : MOVE_ON.pot,
  );
}

let active = false;
function begin(): void {
  if (active) return;
  active = true;
  setShotHook(onShot);
}
function stop(): void {
  if (!active) return;
  active = false;
  clearTimeout(moving);
  setShotHook(null);
  useAidOverride.setState({ value: null });
  useSession.setState({ training: false, hold: null, asked: null, idealAim: null });
  set(OFF);
}
/** Back to ordinary play. */
export function leaveTraining(): void {
  newRack('practice');
}

export function startTraining(): () => void {
  setLeaveHook(stop);
  const a = onAnalysis((review) => {
    if (get().verdict && !get().verdict!.goesOn) set({ review });
  });
  // Placing the cue ball after the ghost's break ends with the first shot.
  const b = useSession.subscribe((s, o) => {
    if (get().kind && s.phase === 'run' && o.phase === 'aim' && !s.demo) set({ verdict: null, review: null });
    if (get().kind && !cueBall(s.balls)) set({ verdict: null });
  });
  return () => {
    a();
    b();
    setLeaveHook(null);
  };
}
