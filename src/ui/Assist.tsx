import { useMemo } from 'react';
import { SYSTEM_NAMES, type SystemKind } from '../coach/diamonds';
import { curveAmount, describeFlight, type Flight } from '../coach/flight';
import { DEFAULT_PARAMS } from '../physics';
import { systemTarget, useAssist } from '../state/assist';
import { useCoach } from '../state/coach';
import { retry, setInput, targets, useSession } from '../state/session';
import { useSettings, world } from '../state/settings';
import { IconClose } from './icons';

const BALL_RADIUS = DEFAULT_PARAMS.R;
const cm = (m: number): string => `${(m * 100).toFixed(Math.abs(m) < 0.1 ? 1 : 0)} cm`;

/** True-scale side view of the hop: apex, landing point and the gap over each ball in the way. */
export function JumpArc({ f }: { f: Flight }) {
  const D = 2 * BALL_RADIUS;
  const end = f.profile[f.profile.length - 1]!.d;
  const far = Math.max(0.55, end + 0.12, ...f.obstacles.map((o) => o.d + D));
  const k = 210 / far;
  const top = Math.max(f.apex + D, D * 1.6) * k;
  const H = top + 26;
  const X = (d: number): number => 6 + d * k;
  const Y = (h: number): number => top + 6 - h * k;
  const block = f.obstacles[0];
  return (
    <figure>
      <svg viewBox={`0 0 222 ${H}`} className="block w-full" role="img" aria-label="Side view of the jump">
        <path d={`M0 ${Y(0)}H222`} stroke="#2a8f96" strokeWidth="2" />
        {f.obstacles.map((o) => (
          <g key={o.id}>
            <circle
              cx={X(o.d)}
              cy={Y(BALL_RADIUS)}
              r={BALL_RADIUS * k}
              fill={o.clearance > 5e-4 ? '#8a6a3c' : '#b3361c'}
            />
            <text x={X(o.d)} y={Y(BALL_RADIUS) + 3} textAnchor="middle" fontSize="8" fill="#fff">
              {o.id}
            </text>
          </g>
        ))}
        <path
          d={'M' + f.profile.map((q) => `${X(q.d).toFixed(1)} ${Y(q.h).toFixed(1)}`).join('L')}
          fill="none"
          stroke="#56b4e9"
          strokeWidth="1.6"
          strokeDasharray="5 2.5"
        />
        <circle cx={X(f.apexAt)} cy={Y(f.apex)} r="2.4" fill="#f1e8d8" />
        <circle
          cx={X(f.apexAt)}
          cy={Y(f.apex + BALL_RADIUS)}
          r={BALL_RADIUS * k}
          fill="#f1e8d8"
          fillOpacity="0.25"
        />
        {f.landing !== null && <path d={`M${X(f.landing) - 4} ${Y(0) + 9}l4 -7l4 7z`} fill="#f1e8d8" />}
      </svg>
      <figcaption className="num text-[12px] leading-relaxed text-soft">
        Peak {cm(f.apex)} at {cm(f.apexAt)}.{' '}
        {f.landing !== null ? `Lands at ${cm(f.landing)}.` : 'Meets something in the air.'}
        {block && (
          <strong className={`block font-medium ${block.clearance > 5e-4 ? 'text-good' : 'text-foul'}`}>
            {block.clearance > 5e-4
              ? `Clears the ${block.id} by ${cm(block.clearance)}`
              : `Clips the ${block.id}: ${cm(-block.clearance)} too low`}
          </strong>
        )}
      </figcaption>
    </figure>
  );
}

/** What an elevated cue does to the path: hop height and sideways curve. */
export function PathCard() {
  const q = useSession((s) => s.readout);
  const balls = useSession((s) => s.balls);
  const elev = useSession((s) => Math.max(s.input.elevation, s.elevation.min));
  const aim = useSession((s) => s.input.aim);
  const phase = useSession((s) => s.phase);
  const preset = useSettings((s) => s.preset);
  const hidden = preset === 'none' || preset === 'reveal' || phase !== 'aim' || !q;
  const flight = useMemo(
    () => (hidden || elev < 0.12 ? null : describeFlight(balls, q.sim, world().p)),
    [hidden, elev, q, balls],
  );
  if (hidden || elev < 0.12) return null;
  const until =
    q.contact?.t ?? q.sim.events.find((e) => e.type === 'cushion' && e.ball === 0)?.t ?? q.sim.duration;
  const bow = curveAmount(q.sim, aim + q.squirt, until);
  const curves = Math.abs(bow) > 0.004;
  if (!curves && !(flight && flight.apex > 0.004)) return null;
  return (
    <section aria-label="Jump and curve" className="surface w-60 p-3 text-[13px] short:w-52 short:p-2">
      {flight && flight.apex > 0.004 && <JumpArc f={flight} />}
      {curves && (
        <p className="num">
          Curves {cm(Math.abs(bow))} {bow > 0 ? 'left' : 'right'}
          <span className="text-soft"> {q.contact ? 'before contact' : 'before the rail'}</span>
        </p>
      )}
    </section>
  );
}

export function DiamondCard() {
  const on = useSettings((s) => s.aids.diamonds);
  const { system, systemKind, systemBusy } = useAssist();
  const phase = useSession((s) => s.phase);
  const s = useSession();
  if (!on || phase !== 'aim') return null;
  const list = targets(s);
  const ball = systemTarget(s);
  const go = (aim: number): void => setInput({ aim });
  return (
    <section aria-label="Diamond system" className="surface pointer-events-auto w-64 p-3 text-[13px]">
      <div className="flex gap-2">
        <select
          aria-label="System"
          className="min-w-0 flex-1"
          value={systemKind}
          onChange={(e) => useAssist.setState({ systemKind: e.target.value as SystemKind, system: null })}
        >
          {(Object.keys(SYSTEM_NAMES) as SystemKind[]).map((k) => (
            <option key={k} value={k}>
              {SYSTEM_NAMES[k]}
            </option>
          ))}
        </select>
        {list.length > 1 && (
          <select
            aria-label="Target ball"
            className="w-16"
            value={ball ?? ''}
            onChange={(e) => useAssist.setState({ systemBall: +e.target.value })}
          >
            {list.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        )}
      </div>
      {system ? (
        <div className="mt-2">
          <p className="num font-medium">{system.label}</p>
          <p className="num mt-1 text-soft">{system.verdict}</p>
          <div className="mt-2 flex gap-2">
            <button className="btn" onClick={() => go(system.aim)}>
              Aim by system
            </button>
            {system.corrected !== null && (
              <button className="btn" onClick={() => go(system.corrected!)}>
                Aim corrected
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-soft">
          {systemBusy ? 'Working it out…' : 'No route of this kind from here. Try another system or ball.'}
        </p>
      )}
    </section>
  );
}

/** One line on what happened, the likely cause, and a single correction. */
export function AnalysisCard() {
  const a = useAssist((s) => s.analysis);
  const reveal = useAssist((s) => s.reveal);
  const phase = useSession((s) => s.phase);
  const can = useSession((s) => s.canUndo);
  const coaching = useCoach((s) => s.status !== 'off');
  if (!a || phase !== 'aim' || coaching) return null;
  return (
    <section
      aria-label="Shot review"
      className="surface pointer-events-auto w-72 max-w-full p-3 text-[13px] short:w-64 short:p-2"
    >
      <div className="flex items-start justify-between gap-2">
        <h2
          className={`font-serif text-[16px] leading-snug font-medium ${a.potted && a.position !== 'poor' ? 'text-good' : ''}`}
        >
          {a.headline}
        </h2>
        <button
          className="-mt-1 -mr-1 p-1 text-soft hover:text-paper"
          onClick={() => useAssist.setState({ analysis: null, reveal: null })}
        >
          <IconClose />
          <span className="sr-only">Close shot review</span>
        </button>
      </div>
      {a.cause && <p className="mt-1 text-soft">{a.cause}</p>}
      <p className="mt-1.5">{a.fix}</p>
      {reveal && (
        <p className="mt-1.5 text-[12px] text-soft">
          On the table: yellow dashes are the ideal line, red dots are your shot.
        </p>
      )}
      {can && (!a.potted || a.position === 'poor') && (
        <button className="btn mt-2.5 w-full" onClick={() => retry(a.ideal)}>
          {a.ideal === null ? 'Retry this shot' : 'Retry with the ideal line'}
        </button>
      )}
    </section>
  );
}
