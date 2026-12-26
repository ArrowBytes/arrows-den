import { useEffect, useId, useRef, useState, type PointerEvent as RPE } from 'react';
import { MISCUE_START, MPH, TIP_UNIT, miscueRisk, speedLabel, type CueKind } from '../physics';
import { live } from '../state/live';
import { currentShot, setInput, shoot, shotBlocked, useSession } from '../state/session';
import { showSpeed, STACKED, useSettings } from '../state/settings';
import { IconLock } from './icons';

const MAX = { playing: 9, jump: 9, break: 12 };
const MIN = 0.22;
/** Square-law slider: half its travel covers the soft speeds where control matters. */
const toSpeed = (s: number, cue: CueKind): number => MIN + (MAX[cue] - MIN) * s * s;
const toSlider = (v: number, cue: CueKind): number => Math.sqrt(Math.max(0, (v - MIN) / (MAX[cue] - MIN)));
const deg = (r: number): number => (r * 180) / Math.PI;

export function tipWords(a: number, b: number): string {
  const part = (v: number, pos: string, neg: string): string => {
    const n = Math.round((Math.abs(v) / TIP_UNIT) * 2) / 2;
    if (n === 0) return '';
    const amount =
      n === 0.5
        ? 'half a tip'
        : n === 1
          ? 'one tip'
          : `${String(n).replace('.5', '½').replace(/^0/, '')} tips`;
    return `${amount} ${v > 0 ? pos : neg}`;
  };
  return (
    [part(b, 'above centre', 'below centre'), part(a, 'right', 'left')].filter(Boolean).join(', ') ||
    'centre ball'
  );
}

export function TipPad({ size = 132 }: { size?: number }) {
  const a = useSession((s) => s.input.a);
  const b = useSession((s) => s.input.b);
  const ref = useRef<SVGSVGElement>(null);
  const grad = useId();
  const risk = miscueRisk(a, b);
  const pick = (e: RPE): void => {
    if (e.type === 'pointermove' && !e.buttons) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = ref.current!.getBoundingClientRect();
    let x = (((e.clientX - r.left) / r.width) * 2 - 1) * 1.06;
    let y = -(((e.clientY - r.top) / r.height) * 2 - 1) * 1.06;
    if (Math.hypot(x, y) < 0.05) x = y = 0;
    setInput({ a: x, b: y });
  };
  return (
    <div>
      <svg
        ref={ref}
        viewBox="-1.06 -1.06 2.12 2.12"
        style={{ width: size, maxWidth: '100%' }}
        className="mx-auto block touch-none"
        role="application"
        aria-label={`Tip position: ${tipWords(a, b)}. Use W, A, S and D to move the tip.`}
        onPointerDown={pick}
        onPointerMove={pick}
      >
        <defs>
          <radialGradient id={grad} cx="0.42" cy="0.32" r="0.8">
            <stop offset="0" stopColor="#fffdf6" />
            <stop offset="0.6" stopColor="#ece3d0" />
            <stop offset="1" stopColor="#a89a82" />
          </radialGradient>
        </defs>
        <circle r="1" fill={`url(#${grad})`} />
        <circle
          r={MISCUE_START}
          fill="none"
          stroke="#a3341d"
          strokeWidth="0.018"
          strokeDasharray="0.05 0.035"
        />
        {[1, 2].map((k) => (
          <circle
            key={k}
            r={k * TIP_UNIT * 0.999}
            fill="none"
            stroke="#54483a"
            strokeOpacity={k === 2 ? 0 : 0.4}
            strokeWidth="0.01"
          />
        ))}
        <path d="M-1 0H1M0-1V1" stroke="#54483a" strokeOpacity="0.35" strokeWidth="0.01" />
        <circle
          cx={a}
          cy={-b}
          r="0.115"
          fill={risk > 0 ? '#b3361c' : '#2f6181'}
          stroke="#17100a"
          strokeWidth="0.02"
        />
        <circle cx={a} cy={-b} r="0.02" fill="#fff" />
      </svg>
      <div className="mt-1 flex min-h-5 items-center justify-between gap-2 text-[12px]">
        <span className={risk > 0 ? 'text-foul' : 'text-soft'}>
          {risk > 0 ? `Miscue risk ${Math.round(risk * 100)}%` : tipWords(a, b)}
        </span>
        {(a !== 0 || b !== 0) && (
          <button
            className="text-brass underline underline-offset-2"
            onClick={() => setInput({ a: 0, b: 0 })}
          >
            Centre
          </button>
        )}
      </div>
    </div>
  );
}

/** Side view of the cue, the ball and whatever forces the cue up. */
export function ElevationControl() {
  const want = useSession((s) => s.input.elevation);
  const { min, blocker } = useSession((s) => s.elevation);
  const e = Math.max(want, min);
  const set = (d: number): void => setInput({ elevation: (d * Math.PI) / 180 });
  const c = Math.cos(e);
  const s = Math.sin(e);
  const why =
    blocker === 'none' || want > min + 0.005
      ? ''
      : blocker === 'rail'
        ? 'Raised to clear the rail'
        : `Raised to clear the ${blocker} ball`;
  return (
    <div>
      <svg viewBox="0 0 150 62" className="block w-full" aria-hidden="true">
        <path d="M0 54H150" stroke="#2a8f96" strokeWidth="3" />
        <circle cx="112" cy="44" r="8.5" fill="#ece3d0" />
        {min > 0.02 && (
          <path
            d={`M112 44 L${112 - 104 * Math.cos(min)} ${44 - 104 * Math.sin(min)}`}
            stroke="#ff9d7f"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}
        {blocker === 'rail' && <rect x="0" y="43" width="64" height="11" fill="#5a3420" />}
        {typeof blocker === 'number' && <circle cx="90" cy="44" r="8.5" fill="#c9772c" />}
        <path
          d={`M${112 - 9.5 * c} ${44 - 9.5 * s} L${112 - 118 * c} ${44 - 118 * s}`}
          stroke="#dcbf8d"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <label className="flex items-center gap-3 text-[12px] text-soft">
        <span className="shrink-0">Cue angle</span>
        <input
          type="range"
          min={0}
          max={80}
          step={0.5}
          value={deg(e)}
          onChange={(v) => set(+v.target.value)}
          aria-label="Cue elevation in degrees"
          aria-valuetext={`${deg(e).toFixed(0)} degrees. ${why}`}
        />
        <span className="num w-8 shrink-0 text-right text-paper">{deg(e).toFixed(0)}°</span>
      </label>
      {why && (
        <p className={`text-[12px] ${min > 0.12 ? 'text-foul' : 'text-soft'}`}>
          {why} ({deg(min).toFixed(0)}° minimum)
        </p>
      )}
    </div>
  );
}

function PowerControl() {
  const speed = useSession((s) => s.input.speed);
  const cue = useSession((s) => s.input.cue);
  const units = useSettings((s) => s.units);
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="num text-[17px] font-semibold">{showSpeed(speed, units)}</span>
        <span className="text-[13px] text-soft">{speedLabel(speed / MPH)}</span>
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.002}
        value={toSlider(speed, cue)}
        aria-label="Shot speed"
        aria-valuetext={`${showSpeed(speed, units)}, ${speedLabel(speed / MPH)}`}
        onChange={(e) => setInput({ speed: toSpeed(+e.target.value, cue) })}
      />
    </label>
  );
}

/** Pull back, then push through. Speed comes from how fast the hand moves as it passes the ball. */
function StrokePad() {
  const units = useSettings((s) => s.units);
  const [view, setView] = useState({ pull: 0, speed: 0 });
  const track = useRef<{ y0: number; pts: { t: number; y: number }[]; drawn: number } | null>(null);
  const reset = (): void => {
    track.current = null;
    live.pull = 0.03;
    live.invalidate();
    setView((v) => ({ ...v, pull: 0 }));
  };
  const speedNow = (): number => {
    const p = track.current!.pts;
    const z = p[p.length - 1]!;
    const a = p.find((q) => z.t - q.t < 70) ?? p[0]!;
    const px = (a.y - z.y) / Math.max(8, z.t - a.t); // px per ms, upward positive
    const cue = useSession.getState().input.cue;
    return Math.max(MIN, Math.min(MAX[cue], px * 2.4 + px * px * 0.9));
  };
  const move = (e: RPE): void => {
    const k = track.current;
    if (!k) return;
    k.pts.push({ t: e.timeStamp, y: e.clientY });
    if (k.pts.length > 40) k.pts.shift();
    const d = e.clientY - k.y0;
    k.drawn = Math.max(k.drawn, d);
    if (k.drawn > 14 && d <= 0) {
      const v = speedNow();
      setView({ pull: 0, speed: v });
      track.current = null;
      live.pull = 0.03;
      setInput({ speed: v });
      shoot(v);
      return;
    }
    const pull = Math.max(0, Math.min(1, d / 150));
    live.pull = 0.02 + pull * 0.26;
    live.invalidate();
    setView((v) => ({ ...v, pull }));
  };
  return (
    <div>
      <div
        className="relative h-40 w-full touch-none overflow-hidden rounded border border-line bg-black/30 short:h-24"
        role="application"
        aria-label="Stroke pad. Drag down to draw the cue back, then push up through the line to shoot. Keyboard: use the power method."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          track.current = { y0: e.clientY, pts: [{ t: e.timeStamp, y: e.clientY }], drawn: 0 };
        }}
        onPointerMove={move}
        onPointerUp={reset}
        onPointerCancel={reset}
      >
        <div className="absolute inset-x-0 top-7 border-t border-dashed border-brass/70" />
        <div className="absolute left-1/2 top-2 size-4 -translate-x-1/2 rounded-full bg-[#ece3d0]" />
        <div
          className="absolute left-1/2 w-2 -translate-x-1/2 rounded-t bg-[#dcbf8d]"
          style={{ top: 30 + view.pull * 90, bottom: 0 }}
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-2 px-2 text-center text-[12px] text-paper [text-shadow:0_1px_3px_#000]">
          Pull down, push up through the line
        </span>
      </div>
      <p className="num mt-1 text-[12px] text-soft">
        {view.speed
          ? `Last stroke ${showSpeed(view.speed, units)}, ${speedLabel(view.speed / MPH)}`
          : 'Faster push, faster shot'}
      </p>
    </div>
  );
}

export function ShotConsole() {
  const method = useSettings((s) => s.shotMethod);
  const set = useSettings((s) => s.set);
  const phase = useSession((s) => s.phase);
  const locked = useSession((s) => s.locked);
  const cue = useSession((s) => s.input.cue);
  const blocked = useSession(shotBlocked);
  const [more, setMore] = useState(true);
  useEffect(() => {
    if (matchMedia(`${STACKED}, (max-height: 520px)`).matches) setMore(false);
  }, []);
  const min = useSession((s) => s.elevation.min);
  const elev = useSession((s) => s.input.elevation);
  const [steep, setSteep] = useState(false);
  const elevated = Math.max(min, elev) > 0.14;
  if (phase !== 'aim') return null;
  return (
    <section
      aria-label="Shot controls"
      data-cover="side"
      className="surface pointer-events-auto flex w-60 flex-col gap-3 p-3 stack:w-full stack:flex-row stack:items-center short:w-60 short:gap-1 short:p-2"
    >
      <div className="stack:w-28 stack:shrink-0 short:hidden">
        <TipPad />
      </div>
      <div className="hidden short:block">
        <TipPad size={92} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 short:gap-1">
        {(more || elevated) && (
          <div className="stack:hidden short:hidden">
            <ElevationControl />
          </div>
        )}
        {steep && (
          <div className="wide:tall:hidden">
            <ElevationControl />
          </div>
        )}
        <div className="flex items-center justify-between gap-1 text-[12px]">
          <select
            value={cue}
            aria-label="Cue"
            className="min-w-0 flex-1 text-[13px]"
            onChange={(e) => setInput({ cue: e.target.value as CueKind })}
          >
            <option value="playing">Playing</option>
            <option value="jump">Jump</option>
            <option value="break">Break</option>
          </select>
          <button
            className={`btn btn-quiet px-2 wide:tall:hidden ${steep ? 'on' : ''}`}
            aria-expanded={steep}
            aria-label={`Cue angle ${deg(Math.max(min, elev)).toFixed(0)} degrees`}
            onClick={() => setSteep(!steep)}
          >
            <svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">
              <path d="M1 11H15M1 11L14 2" stroke="currentColor" strokeWidth="1.5" fill="none" />
            </svg>
            <span className="num">{deg(Math.max(min, elev)).toFixed(0)}°</span>
          </button>
          <button
            className={`btn btn-quiet px-2 touch:hidden ${locked ? 'on' : ''}`}
            aria-pressed={locked}
            onClick={() => useSession.setState({ locked: !locked })}
            title="Lock aim (L)"
          >
            <IconLock open={!locked} />
            <span className="sr-only">Lock aim</span>
          </button>
          <button
            className="btn btn-quiet px-2"
            onClick={() => set({ shotMethod: method === 'power' ? 'stroke' : 'power' })}
            title="Switch between exact power and a pull-and-push stroke"
          >
            {method === 'power' ? 'Stroke' : 'Power'}
          </button>
        </div>
        {method === 'power' ? (
          <>
            <PowerControl />
            <button
              className="btn btn-brass h-11 text-[15px]"
              disabled={!!blocked}
              title={blocked ?? 'Space'}
              onClick={() => shoot()}
            >
              Shoot
            </button>
          </>
        ) : (
          <StrokePad />
        )}
      </div>
    </section>
  );
}
export { currentShot };
