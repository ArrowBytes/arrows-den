import { create } from 'zustand';
import {
  cueSpeedFor,
  makeRng,
  minElevation,
  simulate,
  type BallPos,
  type CueKind,
  type Elevation,
  type Shot,
  type SimResult,
} from '../physics';
import {
  applyEightBall,
  applyNineBall,
  decideEightBall,
  decideNineBall,
  eightBallRack,
  extractFacts,
  legalTargets,
  lowest,
  newEightBall,
  newNineBall,
  nineBallRack,
  spotBall,
  type Call,
  type EightBallState,
  type Foul,
  type NineBallState,
  type ShotFacts,
} from '../rules';
import { computePreview, type Preview } from '../coach/preview';
import { ghostAim, pathClear, pocketTarget, wrap } from '../coach/aim';
import { quickPot } from '../coach/position';
import { nearestLegal, sanitize } from './layouts';
import { useSettings, world } from './settings';

export type Mode = 'nine' | 'eight' | 'practice';
export type CameraMode = 'cue' | 'standing' | 'orbit' | 'top' | 'follow';
export type Phase = 'aim' | 'run' | 'replay';
export type Panel = 'none' | 'settings' | 'learn' | 'drills' | 'progress' | 'layouts' | 'shortcuts' | 'menu';

export interface ShotInput {
  aim: number;
  a: number;
  b: number;
  /** Requested elevation in radians; the real one is never below what obstacles allow. */
  elevation: number;
  /** Cue-ball speed for a centre hit, m/s. */
  speed: number;
  cue: CueKind;
}

export interface ShotRecord {
  start: BallPos[];
  input: ShotInput;
  shot: Shot;
  result: SimResult;
  facts: ShotFacts;
  mode: Mode;
  game: NineBallState | EightBallState | null;
  foul: Foul | null;
  /** Object ball the player was going for, and the pocket, when known. */
  target: { ball: number; pocket: number } | null;
}

interface Snapshot {
  balls: BallPos[];
  input: ShotInput;
  mode: Mode;
  game: NineBallState | EightBallState | null;
  placing: boolean;
}

export interface Session {
  mode: Mode;
  game: NineBallState | EightBallState | null;
  balls: BallPos[];
  /** Ball in hand is being placed. */
  placing: boolean;
  input: ShotInput;
  elevation: Elevation;
  locked: boolean;
  phase: Phase;
  camera: CameraMode;
  panel: Panel;
  message: { text: string; tone: 'info' | 'good' | 'foul' } | null;
  last: ShotRecord | null;
  canUndo: boolean;
  /** Increments for every completed shot. */
  shots: number;
  replaySpeed: number;
  /** Numbers for the read-outs, refreshed at a modest rate from the scene. */
  readout: Preview | null;
  /** A demonstration is playing: the table returns to how it was afterwards. */
  demo: boolean;
  /** A lesson or drill owns the table. */
  training: boolean;
  /** Why shooting is paused, or null. */
  hold: string | null;
  /** The pot a lesson or drill asks for; otherwise it is inferred from the aim. */
  asked: { ball: number; pocket: number } | null;
  /** Retry shows the ideal line on top of the player's own. */
  idealAim: number | null;
}

let seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
export const nextSeed = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);

const undoStack: Snapshot[] = [];
/** The table as it was when this rack or layout was set up. */
let origin: Snapshot | null = null;
const markOrigin = (): void => {
  const { balls, input, mode, game, placing } = get();
  origin = { balls, input, mode, game, placing };
};

export const useSession = create<Session>(() => ({
  mode: 'nine',
  game: null,
  balls: [],
  placing: false,
  input: { aim: 0, a: 0, b: 0, elevation: 0, speed: 2.2, cue: 'playing' },
  elevation: { min: 0, blocker: 'none' },
  locked: false,
  phase: 'aim',
  camera: 'cue',
  panel: 'none',
  message: null,
  last: null,
  canUndo: false,
  shots: 0,
  replaySpeed: 1,
  readout: null,
  idealAim: null,
  demo: false,
  training: false,
  hold: null,
  asked: null,
}));
const get = useSession.getState;
const set = useSession.setState;

/** Called after every finished shot; lessons and drills register here. Return true to take over the layout. */
type ShotHook = (r: ShotRecord) => boolean;
let shotHook: ShotHook | null = null;
export const setShotHook = (h: ShotHook | null): void => {
  shotHook = h;
};

let leaveHook: (() => void) | null = null;
/** Called when the player leaves a lesson or drill for another table. */
export const setLeaveHook = (h: (() => void) | null): void => {
  leaveHook = h;
};

export const cueBall = (balls: readonly BallPos[]): BallPos | undefined => balls.find((b) => b.id === 0);

/** The full shot as the physics engine sees it. */
export function currentShot(s: Session = get()): Shot {
  const { p } = world();
  return {
    aim: s.input.aim,
    a: s.input.a,
    b: s.input.b,
    elevation: Math.max(s.input.elevation, s.elevation.min),
    speed: cueSpeedFor(s.input.speed, s.input.cue, p),
    cue: s.input.cue,
    shaft: useSettings.getState().shaft,
  };
}

function withElevation(balls: readonly BallPos[], input: ShotInput): Elevation {
  const c = cueBall(balls);
  if (!c) return { min: 0, blocker: 'none' };
  const { p, table } = world();
  return minElevation(
    c.x,
    c.y,
    input,
    table,
    p,
    balls.filter((b) => b.id !== 0),
  );
}

export function setInput(patch: Partial<ShotInput>): void {
  const s = get();
  if (s.phase !== 'aim') return;
  if (s.locked && patch.aim !== undefined) {
    const { aim: _aim, ...rest } = patch;
    patch = rest;
  }
  const input = { ...s.input, ...patch };
  const r = Math.hypot(input.a, input.b);
  if (r > 0.6) {
    input.a *= 0.6 / r;
    input.b *= 0.6 / r;
  }
  input.elevation = Math.max(0, Math.min(1.45, input.elevation));
  input.speed = Math.max(0.22, Math.min(input.cue === 'break' ? 12 : 9, input.speed));
  set({ input, elevation: withElevation(s.balls, input) });
}

/** Balls the shooter may legally play first; everything when rules are off. */
export function targets(s: Session = get()): number[] {
  if (s.game?.kind === 'nine') return s.game.onTable.length ? [lowest(s.game)] : [];
  if (s.game?.kind === 'eight') return s.game.phase === 'break' ? s.game.onTable : legalTargets(s.game);
  return s.balls.filter((b) => b.id !== 0).map((b) => b.id);
}

export function aimAt(x: number, y: number): void {
  const c = cueBall(get().balls);
  if (c && Math.hypot(x - c.x, y - c.y) > 0.01) setInput({ aim: Math.atan2(y - c.y, x - c.x) });
}

/** Point the cue at the nearest legal target so the next shot starts somewhere sensible. */
function defaultAim(): void {
  const s = get();
  const c = cueBall(s.balls);
  if (!c) return;
  const t = new Set(targets(s));
  const near = s.balls
    .filter((b) => t.has(b.id))
    .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  if (near) aimAt(near.x, near.y);
}

const PLAY_INPUT = { a: 0, b: 0, elevation: 0, speed: 2.2, cue: 'playing' as const };
const BREAK_INPUT = { a: 0, b: 0, elevation: 0, speed: 8.6, cue: 'break' as const };

export function newRack(mode: Mode = get().mode, players = useSettings.getState().players): void {
  leaveHook?.();
  const { p, table } = world();
  const st = useSettings.getState();
  const old = get().game;
  const s = nextSeed();
  undoStack.length = 0;
  let balls: BallPos[];
  let game: Session['game'] = null;
  const keep =
    old && old.kind === (mode === 'nine' ? 'nine' : 'eight') && old.players === players ? old : null;
  const breaker = keep && players === 2 ? 1 - keep.breaker : 0;
  if (mode === 'nine') {
    balls = nineBallRack(table, p, s, st.rackStyle);
    game = newNineBall(players, breaker, keep?.score, st.threeBallRule && players === 2);
  } else if (mode === 'eight') {
    balls = eightBallRack(table, p, s);
    game = newEightBall(players, breaker, keep?.score);
  } else {
    balls = [
      { id: 1, x: 0.55, y: 0.12 },
      { id: 2, x: 0.2, y: -0.35 },
      { id: 3, x: -0.25, y: 0.4 },
    ];
  }
  const breakShot = mode !== 'practice';
  // Most 9-ball players break from near the side rail; this also gives a clear view of the 1.
  const cue = breakShot
    ? { id: 0, x: table.headX - 0.02, y: mode === 'nine' ? -table.W * 0.22 : 0.03 }
    : { id: 0, x: -0.45, y: -0.05 };
  set({
    mode,
    game,
    training: false,
    hold: null,
    balls: [cue, ...balls],
    placing: breakShot,
    phase: 'aim',
    last: null,
    canUndo: false,
    locked: false,
    message: null,
    idealAim: null,
    readout: null,
    input: { ...get().input, ...(breakShot ? BREAK_INPUT : PLAY_INPUT) },
  });
  if (breakShot) aimAt(balls[0]!.x, balls[0]!.y);
  else defaultAim();
  markOrigin();
}

/** Replace the layout in free practice (or for lessons and drills). */
export function setLayout(balls: readonly BallPos[], input: Partial<ShotInput> = {}, training = false): void {
  if (!training) leaveHook?.();
  const { p, table } = world();
  undoStack.length = 0;
  set({
    mode: 'practice',
    game: null,
    training,
    hold: null,
    balls: sanitize(balls, table, p),
    placing: false,
    phase: 'aim',
    last: null,
    canUndo: false,
    locked: false,
    message: null,
    idealAim: null,
    input: { ...get().input, ...PLAY_INPUT, ...input },
  });
  if (input.aim === undefined) defaultAim();
  else setInput({});
  markOrigin();
}

/** Furthest toward the foot that ball in hand allows. */
export function handLimit(s: Session = get()): number {
  const kitchen = s.game && s.game.ballInHand === 'kitchen';
  return kitchen ? world().table.headX - 1e-4 : Infinity;
}

export const canMove = (id: number, s: Session = get()): boolean =>
  s.phase === 'aim' && ((s.mode === 'practice' && !s.training) || (id === 0 && s.placing));

export function moveBall(id: number, x: number, y: number): boolean {
  const s = get();
  if (!canMove(id, s)) return false;
  const { p, table } = world();
  const spot = nearestLegal(x, y, id, s.balls, table, p, id === 0 ? handLimit(s) : Infinity);
  if (!spot) return false;
  const balls = s.balls.map((b) => (b.id === id ? { id, ...spot } : b));
  set({ balls, elevation: withElevation(balls, s.input), idealAim: null });
  return true;
}

export function addBall(id: number): void {
  const s = get();
  if (s.mode !== 'practice' || s.training || s.balls.some((b) => b.id === id)) return;
  const { p, table } = world();
  const spot = nearestLegal(id === 0 ? table.headX : table.footX, 0, id, s.balls, table, p);
  if (spot) set({ balls: [...s.balls, { id, ...spot }] });
}

export function removeBall(id: number): void {
  const s = get();
  if (s.mode === 'practice' && !s.training && id !== 0) set({ balls: s.balls.filter((b) => b.id !== id) });
}

export function setCall(call: Call | null): void {
  const g = get().game;
  if (g?.kind === 'eight') set({ game: { ...g, call } });
}

export function togglePushOut(): void {
  const g = get().game;
  if (g?.kind === 'nine' && g.canPushOut) set({ game: { ...g, pushOut: !g.pushOut } });
}

/** Reason the shot cannot be played yet, or null. */
export function shotBlocked(s: Session = get()): string | null {
  if (s.phase !== 'aim') return 'Wait for the balls to stop.';
  if (s.hold) return s.hold;
  if (!cueBall(s.balls)) return 'Place the cue ball first.';
  if (s.game?.decision) return 'Choose an option first.';
  if (s.game?.phase === 'over') return 'The rack is over. Start a new one.';
  if (s.elevation.min > 1.48) return 'No room for the cue here. Aim somewhere else.';
  return null;
}

/** The pocket the player most plausibly meant: the called one, else where the preview sends the ball. */
function inferTarget(s: Session, q: Preview): ShotRecord['target'] {
  if (s.asked) return s.asked;
  if (s.game?.kind === 'eight' && s.game.call && s.game.call !== 'safety') return s.game.call;
  if (!q.contact) return null;
  if (q.pocket !== null) return { ball: q.contact.ball, pocket: q.pocket };
  // A miss: which pocket was this aim closest to? Judged by aim, because a small aim error sends the ball far off.
  const { table, p } = world();
  const { skill } = useSettings.getState();
  const cue = cueBall(s.balls)!;
  const id = q.contact.ball;
  const ob = s.balls.find((b) => b.id === id)!;
  let best: { pocket: number; off: number } | null = null;
  for (const k of table.pockets) {
    const g = pocketTarget(k);
    const h = ghostAim(cue, ob, g.x, g.y, p.R);
    const off = Math.abs(wrap(s.input.aim - h.aim));
    const chance = quickPot(cue, ob, k.id, table, p, skill);
    if (off > 0.055 || chance < 0.02 || !pathClear(s.balls, ob.x, ob.y, g.x, g.y, p.R, [id])) continue;
    const score = off + (1 - chance) * 0.02;
    if (!best || score < best.off) best = { pocket: k.id, off: score };
  }
  return best ? { ball: id, pocket: best.pocket } : null;
}

export function shoot(speed?: number): boolean {
  const s = get();
  if (shotBlocked(s)) return false;
  // 8-ball calls default to what the player is visibly aiming at, so an obvious shot never needs a dialog.
  const { p, table } = world();
  const plan = computePreview(s.balls, currentShot(s), table, p);
  const target = inferTarget(s, plan);
  let game = s.game;
  if (game?.kind === 'eight' && game.phase === 'play' && game.call === null)
    game = { ...game, call: target ?? 'safety' };
  const input = speed === undefined ? s.input : { ...s.input, speed };
  const shot: Shot = { ...currentShot({ ...s, input }), miscueRoll: makeRng(nextSeed())() };
  undoStack.push({ balls: s.balls, input: s.input, mode: s.mode, game: s.game, placing: s.placing });
  if (undoStack.length > 60) undoStack.shift();
  const result = simulate(s.balls, shot, table, p, { record: true });
  const facts = extractFacts(s.balls, result, table, p, shot.b < -0.45);
  set({
    phase: 'run',
    placing: false,
    game,
    message: null,
    canUndo: true,
    idealAim: null,
    last: { start: s.balls, input, shot, result, facts, mode: s.mode, game, foul: null, target },
  });
  return true;
}

let beforeDemo: (Snapshot & { last: ShotRecord | null; idealAim: number | null; done?: () => void }) | null =
  null;

/** Play a shot for the player to watch. Nothing is scored and the table is put back afterwards. */
export function demonstrate(
  input: ShotInput,
  balls: readonly BallPos[] = get().balls,
  done?: () => void,
): void {
  const s = get();
  if (s.phase !== 'aim') return;
  const { p, table } = world();
  beforeDemo = {
    balls: s.balls,
    input: s.input,
    mode: s.mode,
    game: s.game,
    placing: s.placing,
    last: s.last,
    idealAim: s.idealAim,
    done,
  };
  const start = [...balls];
  set({ balls: start });
  const shot = currentShot({ ...s, input, elevation: withElevation(start, input) });
  const result = simulate(start, shot, table, p, { record: true });
  const facts = extractFacts(start, result, table, p);
  set({
    phase: 'run',
    demo: true,
    message: null,
    last: { start, input, shot, result, facts, mode: s.mode, game: s.game, foul: null, target: null },
  });
}

function endDemo(): void {
  const q = beforeDemo!;
  beforeDemo = null;
  set({
    phase: 'aim',
    demo: false,
    balls: q.balls,
    input: q.input,
    last: q.last,
    idealAim: q.idealAim,
    placing: q.placing,
    elevation: withElevation(q.balls, q.input),
    readout: null,
  });
  q.done?.();
}

/** Called by the scene when playback of a live shot reaches the end. */
export function finishShot(): void {
  const s = get();
  const rec = s.last;
  if (s.phase !== 'run' || !rec) return;
  if (s.demo) {
    endDemo();
    return;
  }
  const { p, table } = world();
  const { facts } = rec;
  let balls: BallPos[] = rec.result.balls.filter((b) => b.s === 0).map((b) => ({ id: b.id, x: b.x, y: b.y }));
  let game = s.game;
  let message: Session['message'] = null;
  let foul: Foul | null = null;
  if (game) {
    const o = game.kind === 'nine' ? applyNineBall(game, facts) : applyEightBall(game, facts);
    game = o.state;
    foul = o.foul;
    for (const id of o.spot) balls.push(spotBall(id, balls, table, p));
    message = { text: o.message, tone: o.foul ? 'foul' : facts.pocketed.length ? 'good' : 'info' };
  } else {
    const notes: string[] = [];
    if (facts.scratch) notes.push('Scratch: the cue ball went into a pocket.');
    if (facts.cueOff || facts.off.length) notes.push('A ball left the table.');
    if (rec.result.strike?.miscue) notes.push('Miscue: the tip slid off the ball.');
    if (facts.scoop) notes.push('That was a scoop, which is a foul in any game.');
    if (facts.doubleHit)
      notes.push('In a game that is a double hit: the balls were too close to shoot straight through.');
    if (notes.length) message = { text: notes.join(' '), tone: 'foul' };
  }
  if (!cueBall(balls)) {
    const home = nearestLegal(
      table.headX,
      0,
      0,
      balls,
      table,
      p,
      game?.ballInHand === 'kitchen' ? table.headX - 1e-4 : Infinity,
    )!;
    balls = [{ id: 0, ...home }, ...balls];
    if (game && game.ballInHand === 'none' && !game.decision) game = { ...game, ballInHand: 'table' };
  }
  const placing = !!game && game.ballInHand !== 'none' && game.phase !== 'over';
  const wasBreak = rec.game?.phase === 'break';
  set({
    phase: 'aim',
    balls,
    game,
    message,
    placing,
    shots: s.shots + 1,
    last: { ...rec, foul },
    locked: false,
    input: { ...s.input, ...(wasBreak ? PLAY_INPUT : { a: 0, b: 0, elevation: 0 }) },
    readout: null,
  });
  if (shotHook?.(get().last!)) return;
  defaultAim();
  setInput({});
}

export function decide(option: string): void {
  const s = get();
  const g = s.game;
  if (!g?.decision) return;
  const r = g.kind === 'nine' ? decideNineBall(g, option) : decideEightBall(g, option);
  if (r.action === 'rerack') {
    newRack(s.mode, r.state.players);
    set({ game: r.state });
    return;
  }
  const balls = s.balls;
  set({ game: r.state, placing: r.state.ballInHand !== 'none', message: null });
  if (r.state.ballInHand === 'kitchen') {
    const { p, table } = world();
    const home = nearestLegal(table.headX - 0.02, 0, 0, balls, table, p, table.headX - 1e-4);
    if (home) set({ balls: balls.map((b) => (b.id === 0 ? { id: 0, ...home } : b)) });
  }
  defaultAim();
}

function restore(q: Snapshot): void {
  set({
    balls: q.balls,
    mode: q.mode,
    game: q.game,
    placing: q.placing,
    phase: 'aim',
    message: null,
    locked: false,
    canUndo: undoStack.length > 0,
    readout: null,
    input: q.input,
    elevation: withElevation(q.balls, q.input),
  });
}

export function undo(): void {
  if (get().training) return;
  if (get().phase === 'replay') set({ phase: 'aim' });
  const q = undoStack.pop();
  if (q) {
    restore(q);
    set({ idealAim: null });
  }
}

/** Back to how this rack or layout started. */
export function resetTable(): void {
  if (!origin || get().phase === 'run' || get().training) return;
  undoStack.length = 0;
  restore(origin);
  set({ idealAim: null, last: null });
}

/** Put the last shot back exactly as it was, optionally with the ideal line shown. */
export function retry(ideal: number | null = null): void {
  const { last } = get();
  if (!last || get().training) return;
  undo();
  set({ input: last.input, idealAim: ideal, elevation: withElevation(last.start, last.input), last });
}

export function startReplay(speed = 0.5): void {
  if (get().last && get().phase === 'aim') set({ phase: 'replay', replaySpeed: speed });
}
export function endReplay(): void {
  if (get().phase === 'replay') set({ phase: 'aim' });
}
export const setCamera = (camera: CameraMode): void => set({ camera });
export const setPanel = (panel: Panel): void => set((s) => ({ panel: s.panel === panel ? 'none' : panel }));

// A different table size needs a fresh layout; other physics settings apply to the current one.
let size = useSettings.getState().tableSize;
let pockets = useSettings.getState().pockets;
useSettings.subscribe((s) => {
  if (s.tableSize !== size) {
    size = s.tableSize;
    newRack();
  } else if (s.pockets !== pockets && get().balls.length) {
    const { p, table } = world();
    set({ balls: sanitize(get().balls, table, p) });
  }
  pockets = s.pockets;
});
