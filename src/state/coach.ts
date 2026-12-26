import { create } from 'zustand';
import type { CoachRequest, CoachShot } from '../coach/advise';
import type { Zone } from '../scene/overlay';
import { groupOf } from '../rules';
import { askCoach, cancelCoach } from '../workers/client';
import { moveBall, setCall, setInput, targets, useSession, type Session } from './session';
import { useSettings, world } from './settings';

interface CoachState {
  status: 'off' | 'thinking' | 'ready' | 'failed';
  progress: number;
  shot: CoachShot | null;
  /** Why there is no shot to show. */
  note: string | null;
  pushOut: boolean;
  zones: Zone[];
}
const OFF: CoachState = { status: 'off', progress: 0, shot: null, note: null, pushOut: false, zones: [] };
export const useCoach = create<CoachState>(() => OFF);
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
  set(OFF);
  if (useSession.getState().idealAim !== null) useSession.setState({ idealAim: null });
}

export async function coachMe(): Promise<void> {
  const s = useSession.getState();
  if (s.phase !== 'aim') return;
  const { status } = useCoach.getState();
  if (status === 'thinking' || status === 'ready') {
    closeCoach();
    return;
  }
  useSession.setState({ panel: 'none', message: null });
  if (s.game?.decision || s.game?.phase === 'over' || !targets(s).length) {
    const note = s.game?.decision
      ? 'Choose one of the options on the screen first.'
      : s.game?.phase === 'over'
        ? 'This rack is finished.'
        : 'There are no balls to play. Set some up first.';
    set({ ...OFF, status: 'ready', note });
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
  set({ ...OFF, status: 'thinking' });
  try {
    const advice = await askCoach(q, table, p, (progress) => {
      if (useCoach.getState().status === 'thinking') set({ progress });
    });
    if (useCoach.getState().status !== 'thinking' || useSession.getState().balls !== s.balls) return;
    set({ status: 'ready', pushOut: advice.pushOut });
    const k = advice.shots[0];
    if (k) present(k);
  } catch {
    if (useCoach.getState().status === 'thinking') set({ status: 'failed' });
  }
}

/** Mark the shot on the table: ghost ball and line, tip and speed set, and where the cue ball should stop. */
function present(k: CoachShot): void {
  const end = k.kind === 'break' ? undefined : k.sim.balls.find((b) => b.id === 0 && b.s === 0);
  set({ shot: k, zones: end ? [{ x: end.x, y: end.y, r: 0.075 }] : [] });
  if (k.place) moveBall(0, k.place.x, k.place.y);
  const { aim, ...stroke } = k.input;
  setInput(stroke);
  if (useSession.getState().game?.kind === 'eight')
    setCall(k.pots !== null && k.pocket !== null ? { ball: k.pots, pocket: k.pocket } : 'safety');
  useSession.setState({ idealAim: aim });
}

/** Turn the cue on to the marked line. */
export function lineUp(): void {
  const k = useCoach.getState().shot;
  if (!k) return;
  useSession.setState({ locked: false });
  setInput(k.input);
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
      closeCoach();
    }
  });
}
