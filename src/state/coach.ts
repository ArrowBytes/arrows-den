import { create } from 'zustand';
import type { Advice, CoachRequest, CoachShot } from '../coach/advise';
import type { Zone } from '../scene/overlay';
import { groupOf } from '../rules';
import { askCoach, cancelCoach } from '../workers/client';
import { demonstrate, moveBall, setCall, setInput, targets, useSession, type Session } from './session';
import { useSettings, world } from './settings';

interface CoachState {
  status: 'off' | 'thinking' | 'ready' | 'failed';
  progress: number;
  advice: Advice | null;
  pick: number;
  /** Walk-through step, or null. */
  step: number | null;
  /** The player is trying the shot alone: show only the reminder. */
  trying: boolean;
  zones: Zone[];
}
export const useCoach = create<CoachState>(() => ({
  status: 'off',
  progress: 0,
  advice: null,
  pick: 0,
  step: null,
  trying: false,
  zones: [],
}));
const set = useCoach.setState;

const opponents = (s: Session): number[] => {
  const ids = s.balls.map((b) => b.id).filter((b) => b > 0);
  const g = s.game;
  if (g?.kind !== 'eight') return ids;
  const mine = g.groups?.[g.current];
  if (!mine) return ids.filter((b) => b !== 8);
  const theirs = ids.filter((b) => groupOf(b) !== null && groupOf(b) !== mine);
  return theirs.length ? theirs : [8];
};

export function closeCoach(): void {
  cancelCoach();
  set({ status: 'off', advice: null, step: null, trying: false, zones: [] });
  if (useSession.getState().idealAim !== null) useSession.setState({ idealAim: null });
}

export async function coachMe(): Promise<void> {
  const s = useSession.getState();
  if (s.phase !== 'aim') return;
  if (useCoach.getState().status === 'thinking') {
    closeCoach();
    return;
  }
  if (s.game?.decision || s.game?.phase === 'over' || !targets(s).length) {
    useSession.setState({
      message: {
        text: s.game?.decision
          ? 'Choose an option first, then ask the coach.'
          : 'There is no shot to advise on. Set up some balls first.',
        tone: 'info',
      },
    });
    return;
  }
  const { p, table } = world();
  const { skill, shaft } = useSettings.getState();
  const q: CoachRequest = {
    balls: s.balls,
    mode: s.mode,
    targets: targets(s),
    opponent: opponents(s),
    breaking: s.game?.phase === 'break',
    place: s.placing && s.game?.phase !== 'break' ? (s.game?.ballInHand ?? 'none') : 'none',
    canPushOut: s.game?.kind === 'nine' && s.game.canPushOut,
    skill,
    shaft,
  };
  useSession.setState({ panel: 'none', message: null });
  set({ status: 'thinking', progress: 0, advice: null, pick: 0, step: null, trying: false, zones: [] });
  try {
    const advice = await askCoach(q, table, p, (progress) => {
      if (useCoach.getState().status === 'thinking') set({ progress });
    });
    if (useCoach.getState().status !== 'thinking' || useSession.getState().balls !== s.balls) return;
    set({ status: 'ready', advice });
    pickShot(0);
  } catch {
    if (useCoach.getState().status === 'thinking') set({ status: 'failed' });
  }
}

export const picked = (c = useCoach.getState()): CoachShot | null => c.advice?.shots[c.pick] ?? null;

/** Preview one of the suggestions on the table. */
export function pickShot(pick: number): void {
  set({ pick, step: null, trying: false });
  const k = picked();
  if (!k) return;
  set({ zones: k.place ? [{ ...k.place, r: 0.04 }] : [] });
  setAll(k);
  callFor(k);
}

function callFor(k: CoachShot): void {
  if (useSession.getState().game?.kind === 'eight')
    setCall(k.pots !== null && k.pocket !== null ? { ball: k.pots, pocket: k.pocket } : 'safety');
}

export function setAll(k: CoachShot): void {
  if (k.place) moveBall(0, k.place.x, k.place.y);
  useSession.setState({ locked: false });
  setInput(k.input);
}

export function showMe(): void {
  const k = picked();
  if (!k) return;
  const s = useSession.getState();
  const balls = k.place ? s.balls.map((b) => (b.id === 0 ? { id: 0, ...k.place! } : b)) : s.balls;
  demonstrate(k.input, balls);
}

/** Clear the shot so the player sets it up, with the ideal line left on the cloth. */
export function handOver(walk: boolean): void {
  const k = picked();
  if (!k) return;
  const s = useSession.getState();
  if (!walk && k.place) moveBall(0, k.place.x, k.place.y);
  set({ step: walk ? 0 : null, trying: !walk });
  setInput({
    a: 0,
    b: 0,
    elevation: 0,
    speed: 2.2,
    cue: walk ? 'playing' : k.input.cue,
    aim: k.input.aim + 0.03,
  });
  if (!walk && k.input.cue === 'jump') setInput({ elevation: k.input.elevation });
  callFor(k);
  useSession.setState({ idealAim: s.mode && k.input.aim });
}

export type StepKey = 'place' | 'see' | 'aim' | 'tip' | 'speed' | 'finish';
/** Is this step of the walk-through done on the table? Null for steps that are only read. */
export function stepDone(key: StepKey, k: CoachShot, s: Session): boolean | null {
  const i = s.input;
  const w = k.input;
  switch (key) {
    case 'place': {
      const c = s.balls.find((b) => b.id === 0);
      return !!c && !!k.place && Math.hypot(c.x - k.place.x, c.y - k.place.y) < 0.02;
    }
    case 'aim':
      return Math.abs(Math.atan2(Math.sin(i.aim - w.aim), Math.cos(i.aim - w.aim))) < 0.0035;
    case 'tip':
      return (
        Math.hypot(i.a - w.a, i.b - w.b) < 0.07 &&
        i.cue === w.cue &&
        Math.abs(Math.max(i.elevation, s.elevation.min) - w.elevation) < 0.06
      );
    case 'speed':
      return Math.abs(i.speed / w.speed - 1) < 0.1;
    default:
      return null;
  }
}
export function doStep(key: StepKey, k: CoachShot): void {
  if (key === 'place' && k.place) moveBall(0, k.place.x, k.place.y);
  if (key === 'aim') setInput({ aim: k.input.aim });
  if (key === 'tip') setInput({ a: k.input.a, b: k.input.b, elevation: k.input.elevation, cue: k.input.cue });
  if (key === 'speed') setInput({ speed: k.input.speed });
}

/** Advice belongs to one table position; drop it when that changes. */
export function startCoach(): () => void {
  return useSession.subscribe((s, o) => {
    if (useCoach.getState().status === 'off' || s.demo || o.demo) return;
    const moved =
      s.balls !== o.balls &&
      s.balls.some(
        (b, i) => b.id !== 0 && (b.id !== o.balls[i]?.id || b.x !== o.balls[i]?.x || b.y !== o.balls[i]?.y),
      );
    if (moved || s.phase === 'run' || s.mode !== o.mode) {
      cancelCoach();
      set({ status: 'off', advice: null, step: null, trying: false, zones: [] });
    }
  });
}
