import { create } from 'zustand';
import { positionQuality } from '../coach/position';
import type { ShotAnalysis } from '../coach/analysis';
import type { SystemKind, SystemResult } from '../coach/diamonds';
import type { Landing } from '../coach/skill';
import type { BallPos, Shot } from '../physics';
import { lightWorker } from '../workers/client';
import { live } from './live';
import { currentShot, targets, useSession, type Session } from './session';
import { activeAids, useSettings, world } from './settings';

/** Comparison drawn on the cloth after a shot: what would have worked against what was played. */
export interface Reveal {
  start: BallPos[];
  shot: Shot;
  ideal: number | null;
}

interface Assist {
  landing: Landing | null;
  systemKind: SystemKind;
  /** Object ball for the diamond systems; null means the first legal one. */
  systemBall: number | null;
  system: SystemResult | null;
  systemBusy: boolean;
  analysis: ShotAnalysis | null;
  reveal: Reveal | null;
}
export const useAssist = create<Assist>(() => ({
  landing: null,
  systemKind: 'kick1',
  systemBall: null,
  system: null,
  systemBusy: false,
  analysis: null,
  reveal: null,
}));

type AnalysisHook = (a: ShotAnalysis, s: Session) => void;
const hooks = new Set<AnalysisHook>();
/** Progress tracking and drills listen here. */
export const onAnalysis = (h: AnalysisHook): (() => void) => {
  hooks.add(h);
  return () => hooks.delete(h);
};

export const systemTarget = (s: Session = useSession.getState()): number | null => {
  const list = targets(s);
  const want = useAssist.getState().systemBall;
  return want !== null && list.includes(want) ? want : (list[0] ?? null);
};

let ticket = 0;
let timer = 0;

/** Recompute the slower guides once the aim has settled for a moment. */
export function refreshAssist(): void {
  const mine = ++ticket;
  clearTimeout(timer);
  const { aids } = activeAids();
  if (!aids.landing && !aids.diamonds) {
    const a = useAssist.getState();
    if (a.landing || a.system) useAssist.setState({ landing: null, system: null, systemBusy: false });
    return;
  }
  timer = window.setTimeout(() => {
    const s = useSession.getState();
    if (s.phase !== 'aim' || !s.balls.some((b) => b.id === 0)) return;
    const { p, table } = world();
    const shot = currentShot(s);
    const { skill } = useSettings.getState();
    if (aids.landing && s.game?.phase !== 'break')
      void lightWorker()
        .landing(s.balls, shot, skill, table, p)
        .then((landing) => mine === ticket && useAssist.setState({ landing }));
    else useAssist.setState({ landing: null });
    const ball = systemTarget(s);
    if (aids.diamonds && ball !== null) {
      useAssist.setState({ systemBusy: true });
      void lightWorker()
        .system(useAssist.getState().systemKind, s.balls, ball, shot, table, p)
        .then((system) => mine === ticket && useAssist.setState({ system, systemBusy: false }));
    } else useAssist.setState({ system: null, systemBusy: false });
  }, 130);
}

function review(s: Session): void {
  const rec = s.last!;
  if (rec.game?.phase === 'break') return;
  if (rec.game?.kind === 'nine' && rec.game.pushOut) return;
  if (rec.game?.kind === 'eight' && rec.game.call === 'safety') return;
  // Without a pocket in mind only the obvious failures count toward progress.
  const counts = !!rec.target || !!rec.result.strike?.miscue || rec.facts.firstHit === null;
  const { p, table } = world();
  const { skill } = useSettings.getState();
  const { preset } = activeAids();
  const left = targets(s);
  const goesOn = !rec.facts.scratch && !s.placing && s.game?.phase !== 'over' && left.length > 0;
  const q = goesOn ? positionQuality(s.balls, left, table, p, skill) : null;
  void lightWorker()
    .analyse(
      {
        start: rec.start,
        shot: rec.shot,
        result: rec.result,
        target: rec.target,
        next: q?.score ?? null,
        nextBall: q ? (q.ball >= 0 ? q.ball : left[0]!) : null,
      },
      table,
      p,
    )
    .then((analysis) => {
      const now = useSession.getState();
      if (now.shots !== s.shots) return;
      if (counts) for (const h of hooks) h(analysis, now);
      if (now.phase !== 'aim') return;
      useAssist.setState({
        analysis,
        reveal:
          preset === 'reveal' && rec.target
            ? { start: rec.start, shot: rec.shot, ideal: analysis.ideal }
            : null,
      });
      live.invalidate();
    });
}

/** Wire the session to the worker. Returns a function that disconnects it. */
export function startAssist(): () => void {
  const a = useSession.subscribe((s, o) => {
    if (s.shots !== o.shots && s.last) review(s);
    const cur = useAssist.getState();
    if (s.phase !== 'aim' && o.phase === 'aim' && (cur.analysis || cur.reveal))
      useAssist.setState({ analysis: null, reveal: null, landing: null });
    else if (cur.reveal && s.input !== o.input && s.shots === o.shots) useAssist.setState({ reveal: null });
    if (s.phase === 'aim' && !s.last && cur.analysis) useAssist.setState({ analysis: null, reveal: null });
  });
  const b = useSettings.subscribe(refreshAssist);
  const c = useAssist.subscribe((s, o) => {
    if (s.systemKind !== o.systemKind || s.systemBall !== o.systemBall) refreshAssist();
  });
  return () => {
    a();
    b();
    c();
    clearTimeout(timer);
  };
}
