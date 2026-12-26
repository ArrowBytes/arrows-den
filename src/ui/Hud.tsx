import { useEffect, useRef, useState } from 'react';
import { fractionName, toDeg } from '../coach/aim';
import { POCKET_NAMES } from '../coach/names';
import { legalTargets, lowest } from '../rules';
import { NAME } from '../name';
import { live } from '../state/live';
import {
  decide,
  newRack,
  resetTable,
  retry,
  setCall,
  setCamera,
  setPanel,
  startReplay,
  togglePushOut,
  undo,
  useSession,
  type CameraMode,
  type Mode,
} from '../state/session';
import { useAids, useSettings } from '../state/settings';
import {
  BallIcon,
  IconGear,
  IconInfo,
  IconKeys,
  IconMenu,
  IconPlay,
  IconRack,
  IconReset,
  IconRetry,
  IconUndo,
} from './icons';

const MODES: [Mode, string][] = [
  ['nine', '9-Ball'],
  ['eight', '8-Ball'],
  ['practice', 'Practice'],
];

export function TopBar({ onCoach }: { onCoach?: () => void }) {
  const mode = useSession((s) => s.mode);
  const phase = useSession((s) => s.phase);
  const [open, setOpen] = useState(false);
  const links = (
    <>
      <button
        className="btn btn-quiet"
        onClick={() => {
          setPanel('drills');
          setOpen(false);
        }}
      >
        Drills
      </button>
      <button
        className="btn btn-quiet"
        onClick={() => {
          setPanel('progress');
          setOpen(false);
        }}
      >
        Progress
      </button>
      <button
        className="btn btn-quiet"
        onClick={() => {
          setPanel('layouts');
          setOpen(false);
        }}
      >
        Layouts
      </button>
      <button
        className="btn btn-quiet px-2"
        onClick={() => {
          setPanel('shortcuts');
          setOpen(false);
        }}
        title="Keyboard shortcuts (?)"
      >
        <IconKeys />
        <span className="sr-only">Keyboard shortcuts</span>
      </button>
      <button
        className="btn btn-quiet px-2"
        onClick={() => {
          setPanel('settings');
          setOpen(false);
        }}
        title="Settings"
      >
        <IconGear />
        <span className="sr-only">Settings</span>
      </button>
    </>
  );
  return (
    <header className="recede pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 bg-linear-to-b from-black/85 via-black/55 to-transparent p-3 pb-8 short:p-2 short:pb-4">
      <div className="pointer-events-auto flex items-center gap-1">
        <h1 className="mr-3 font-serif text-[19px] leading-none font-medium tracking-tight whitespace-nowrap max-lg:hidden">
          {NAME}
        </h1>
        <nav aria-label="Game" className="flex">
          {MODES.map(([m, label]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              disabled={phase === 'run'}
              className={`btn btn-quiet px-2.5 whitespace-nowrap max-sm:px-1.5 ${mode === m ? 'text-paper underline decoration-brass decoration-2 underline-offset-8' : ''}`}
              onClick={() => newRack(m)}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="pointer-events-auto flex items-center gap-1">
        {onCoach && (
          <button
            className="btn border-brass/60 whitespace-nowrap text-brass max-sm:px-2"
            disabled={phase !== 'aim'}
            onClick={onCoach}
            title="Coach me (C)"
          >
            Coach me
          </button>
        )}
        <button className="btn max-sm:px-2" onClick={() => setPanel('info')} title="Pool guide (I)">
          <IconInfo />
          <span className="max-sm:sr-only">Info</span>
        </button>
        <div className="hidden items-center lg:flex">{links}</div>
        <button className="btn btn-quiet px-2 lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          <IconMenu />
          <span className="sr-only">Menu</span>
        </button>
        {open && (
          <div className="surface absolute top-14 right-3 flex flex-col items-stretch p-2 lg:hidden short:top-12 short:grid short:grid-cols-2">
            {links}
          </div>
        )}
      </div>
    </header>
  );
}

export function Status() {
  const game = useSession((s) => s.game);
  const mode = useSession((s) => s.mode);
  const placing = useSession((s) => s.placing);
  const phase = useSession((s) => s.phase);
  const contact = useSession((s) => s.readout?.contact?.ball ?? null);
  const pocket = useSession((s) => s.readout?.pocket ?? null);
  const training = useSession((s) => s.training);
  if (training) return null;
  if (!game)
    return mode === 'practice' && phase === 'aim' ? (
      <p className="surface px-3 py-1.5 text-center text-[13px] text-soft short:hidden">
        Free practice. Drag any ball to move it.
      </p>
    ) : null;
  const who = game.players === 2 ? `Player ${game.current + 1}` : null;
  let line: string;
  if (game.phase === 'over')
    line =
      game.winner === null
        ? 'Rack lost'
        : game.players === 2
          ? `Player ${game.winner + 1} wins the rack`
          : 'Rack won';
  else if (game.phase === 'break') line = 'Break';
  else if (game.kind === 'nine')
    line = game.pushOut ? 'Push-out: any contact is allowed' : `Shoot the ${lowest(game)}`;
  else
    line = !game.groups
      ? 'Open table'
      : legalTargets(game)[0] === 8
        ? 'Shoot the 8'
        : `You are ${game.groups[game.current]}`;
  const hand =
    placing && game.phase !== 'over'
      ? game.ballInHand === 'kitchen'
        ? 'Drag the cue ball behind the line'
        : 'Ball in hand: drag the cue ball'
      : null;
  const all =
    game.kind === 'nine' ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  return (
    <div
      data-cover="end"
      className="surface flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1.5 short:py-1"
    >
      <div className="flex items-baseline gap-3 [text-shadow:0_1px_6px_#000]">
        {who && <span className="text-[13px] text-brass">{who}</span>}
        <strong className="font-serif text-[17px] font-medium short:text-[16px]">{line}</strong>
        {game.players === 2 && (
          <span className="num text-[13px] text-soft">
            {game.score[0]}–{game.score[1]}
          </span>
        )}
        {game.kind === 'nine' && game.fouls[game.current]! > 0 && (
          <span className="text-[12px] text-foul">
            {game.fouls[game.current]} foul{game.fouls[game.current]! > 1 ? 's' : ''}
          </span>
        )}
      </div>
      <div
        className="flex flex-wrap justify-center gap-0.5 max-lg:hidden short:hidden"
        role="img"
        aria-label={`On the table: ${game.onTable.filter((b) => b).join(', ')}`}
      >
        {all.map((b) => (
          <BallIcon key={b} id={b} size={18} dim={!game.onTable.includes(b)} />
        ))}
      </div>
      {hand && phase === 'aim' && (
        <span className="text-[13px] text-brass [text-shadow:0_1px_4px_#000]">{hand}</span>
      )}
      {phase === 'aim' && game.kind === 'nine' && game.canPushOut && !game.decision && (
        <button
          className={`btn pointer-events-auto ${game.pushOut ? 'on' : ''}`}
          aria-pressed={game.pushOut}
          onClick={togglePushOut}
        >
          {game.pushOut ? 'Push-out declared' : 'Declare push-out'}
        </button>
      )}
      {phase === 'aim' && game.kind === 'eight' && game.phase === 'play' && !game.decision && (
        <div className="surface pointer-events-auto flex items-center gap-2 px-2 py-1 text-[13px]">
          {game.call === 'safety' ? (
            'Calling safety'
          ) : game.call ? (
            <>
              Calling <BallIcon id={game.call.ball} size={16} /> {POCKET_NAMES[game.call.pocket]}
            </>
          ) : contact !== null && pocket !== null ? (
            <>
              Calling <BallIcon id={contact} size={16} /> {POCKET_NAMES[pocket]}
            </>
          ) : (
            'No pot lined up: plays as aimed'
          )}
          <CallPicker />
        </div>
      )}
    </div>
  );
}

function CallPicker() {
  const game = useSession((s) => s.game);
  if (game?.kind !== 'eight') return null;
  const c = game.call;
  const v = c === null ? '' : c === 'safety' ? 'safety' : `${c.ball}:${c.pocket}`;
  return (
    <select
      aria-label="Call your shot"
      className="max-w-36 text-[12px]"
      value={v}
      onChange={(e) => {
        const q = e.target.value;
        setCall(
          q === ''
            ? null
            : q === 'safety'
              ? 'safety'
              : { ball: +q.split(':')[0]!, pocket: +q.split(':')[1]! },
        );
      }}
    >
      <option value="">Follow my aim</option>
      <option value="safety">Safety</option>
      {legalTargets(game).map((b) => (
        <optgroup key={b} label={`${b} ball`}>
          {POCKET_NAMES.map((n, i) => (
            <option key={i} value={`${b}:${i}`}>
              {b} to {n}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function Messages() {
  const m = useSession((s) => s.message);
  const game = useSession((s) => s.game);
  const phase = useSession((s) => s.phase);
  if (phase !== 'aim') return null;
  return (
    <>
      <div role="status" aria-live="polite" className="contents">
        {m && (
          <p
            data-cover="end"
            className={`surface max-w-md px-3 py-2 text-center text-[14px] ${m.tone === 'foul' ? 'text-foul' : m.tone === 'good' ? 'text-good' : ''}`}
          >
            {m.text}
          </p>
        )}
      </div>
      {game?.decision && (
        <div
          data-cover="end"
          className="surface pointer-events-auto flex max-w-md flex-col gap-2 p-3 text-center"
        >
          <p>
            {game.players === 2 && <span className="text-brass">Player {game.decision.player + 1}: </span>}
            {game.decision.prompt}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {game.decision.options.map((o) => (
              <button key={o.id} className="btn" onClick={() => decide(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {game?.phase === 'over' && (
        <button className="btn btn-brass pointer-events-auto" onClick={() => newRack()}>
          Next rack
        </button>
      )}
    </>
  );
}

/** Cut angle, fraction and the two balls as the player sees them down the cue. */
export function Readout() {
  const q = useSession((s) => s.readout);
  const phase = useSession((s) => s.phase);
  const { aids } = useAids();
  const c = q?.contact;
  const breaking = useSession((s) => s.game?.phase === 'break');
  const overhead = useSession((s) => s.camera === 'top');
  if (phase !== 'aim' || breaking || !c || !(aids.fraction || aids.effects || aids.margin)) return null;
  const cut = Math.abs(toDeg(c.cut));
  const off = Math.sin(c.cut) * 20;
  const m = live.margin;
  const f = (r: number): string =>
    `${Math.abs(toDeg(r)).toFixed(1)}° ${Math.abs(toDeg(r)) < 0.05 ? '' : r > 0 ? 'left' : 'right'}`;
  return (
    <div
      className={`surface flex items-center gap-3 px-3 py-2 text-[13px] ${overhead ? 'stack:hidden' : ''} short:gap-2 short:px-2 short:py-1`}
    >
      {aids.fraction && (
        <>
          <svg viewBox="-26 -13 52 26" width="76" height="38" aria-hidden="true">
            <circle cx={-off / 2} r="10" fill="#d58a24" />
            <circle
              cx={off / 2}
              r="10"
              fill="#f1e8d8"
              fillOpacity="0.55"
              stroke="#f1e8d8"
              strokeWidth="0.8"
            />
          </svg>
          <span className="num">
            <strong className="font-semibold">{fractionName(c.fraction)}</strong>
            <br />
            <span className="text-soft">{cut.toFixed(0)}° cut</span>
          </span>
        </>
      )}
      {aids.margin && m && (
        <span className="num border-l border-line pl-3">
          ±{Math.min(toDeg(m.left), toDeg(m.right)).toFixed(2)}°<br />
          <span className="text-soft">to spare</span>
        </span>
      )}
      {aids.effects && q && (
        <dl className="num grid grid-cols-[auto_auto] gap-x-2 border-l border-line pl-3 text-[12px]">
          <dt className="text-soft">Squirt</dt>
          <dd>{f(q.squirt)}</dd>
          <dt className="text-soft">Swerve</dt>
          <dd>{f(q.swerve)}</dd>
          <dt className="text-soft">Throw</dt>
          <dd>{f(c.throwAngle)}</dd>
        </dl>
      )}
    </div>
  );
}

const CAMERAS: [CameraMode, string][] = [
  ['cue', 'Down the cue'],
  ['standing', 'Standing'],
  ['orbit', 'Orbit'],
  ['top', 'Overhead'],
  ['follow', 'Follow'],
];
export const CAMERA_ORDER = CAMERAS.map((c) => c[0]);

export function Toolbar() {
  const camera = useSession((s) => s.camera);
  const phase = useSession((s) => s.phase);
  const canUndo = useSession((s) => s.canUndo);
  const last = useSession((s) => s.last !== null);
  const rate = useSession((s) => s.replaySpeed);
  const training = useSession((s) => s.training);
  const Tool = ({
    label,
    onClick,
    disabled,
    children,
  }: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    children: React.ReactNode;
  }) => (
    <button className="btn btn-quiet px-2" onClick={onClick} disabled={disabled} title={label}>
      {children}
      <span className="max-xl:sr-only">{label}</span>
    </button>
  );
  return (
    <div data-cover="end" className="recede surface pointer-events-auto flex items-center p-1">
      <select
        aria-label="Camera"
        value={camera}
        className="border-0 bg-transparent text-[13px]"
        onChange={(e) => setCamera(e.target.value as CameraMode)}
      >
        {CAMERAS.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      {phase === 'aim' ? (
        <>
          <Tool label="Undo" onClick={undo} disabled={!canUndo || training}>
            <IconUndo />
          </Tool>
          <Tool label="Retry" onClick={() => retry()} disabled={!last || !canUndo || training}>
            <IconRetry />
          </Tool>
          <Tool label="Replay" onClick={() => startReplay()} disabled={!last}>
            <IconPlay />
          </Tool>
          <Tool label="Reset" onClick={resetTable} disabled={training}>
            <IconReset />
          </Tool>
          <Tool label="Re-rack" onClick={() => newRack()} disabled={training}>
            <IconRack />
          </Tool>
        </>
      ) : (
        <>
          {phase === 'replay' &&
            [0.25, 0.5, 1].map((r) => (
              <button
                key={r}
                className={`btn btn-quiet px-2 num ${rate === r ? 'on' : ''}`}
                aria-pressed={rate === r}
                onClick={() => useSession.setState({ replaySpeed: r })}
              >
                {r}×
              </button>
            ))}
          <button
            className="btn btn-quiet"
            onClick={() => {
              live.skip = true;
            }}
          >
            {phase === 'replay' ? 'End replay' : 'Skip'}
          </button>
        </>
      )}
    </div>
  );
}

/** One line for newcomers, gone after the first shot. */
export function Hint() {
  const seen = useSettings((s) => s.seenIntro);
  const shots = useSession((s) => s.shots);
  const phase = useSession((s) => s.phase);
  const done = useRef(false);
  useEffect(() => {
    if (shots >= 2 && !done.current) {
      done.current = true;
      useSettings.getState().set({ seenIntro: true });
    }
  }, [shots]);
  const busy = useSession((s) => s.message !== null || !!s.game?.decision);
  const breaking = useSession((s) => s.game?.phase === 'break');
  if (seen || busy || phase !== 'aim') return null;
  return (
    <p data-cover="end" className="surface px-3 py-2 text-center text-[14px] stack:mx-auto">
      {breaking
        ? 'Drag to aim, then press Shoot to break.'
        : 'Tap a ball to aim at it, then drag. When the orange line runs into a pocket, shoot.'}
    </p>
  );
}
