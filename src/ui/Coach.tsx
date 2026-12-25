import { useMemo } from 'react';
import { explain } from '../coach/explain';
import {
  closeCoach,
  coachMe,
  doStep,
  handOver,
  pickShot,
  picked,
  setAll,
  showMe,
  stepDone,
  useCoach,
} from '../state/coach';
import { shoot, togglePushOut, useSession } from '../state/session';
import { world } from '../state/settings';
import { IconClose } from './icons';

export function CoachCard() {
  const c = useCoach();
  const s = useSession();
  const k = picked(c);
  const text = useMemo(() => {
    if (!k) return null;
    return explain(
      k,
      world().p,
      k.sim.balls.length ? useSession.getState().balls : [],
      c.advice?.shots.find((o) => o !== k),
    );
  }, [k, c.advice]);
  if (c.status === 'off' || s.demo) return s.demo ? <Watching /> : null;
  if (s.phase !== 'aim') return null;
  return (
    <section
      aria-label="Coach"
      className="surface scroll pointer-events-auto max-h-[calc(100dvh-10rem)] w-80 max-w-full p-4 text-[14px] max-sm:max-h-[38dvh] max-sm:w-full short:max-h-[calc(100dvh-6.5rem)] short:w-72 short:p-3"
    >
      <div className="flex items-start justify-between">
        <p className="eyebrow">Coach</p>
        <button className="-mt-1 -mr-1 p-1 text-soft hover:text-paper" onClick={closeCoach}>
          <IconClose />
          <span className="sr-only">{c.status === 'thinking' ? 'Cancel' : 'Close coach'}</span>
        </button>
      </div>
      {c.status === 'thinking' && (
        <div className="mt-1" role="status">
          <p>Playing out the options…</p>
          <div className="mt-3 h-[3px] w-full overflow-hidden rounded bg-white/15">
            <div className="h-full bg-brass" style={{ width: `${Math.round(c.progress * 100)}%` }} />
          </div>
          <button className="btn mt-3" onClick={closeCoach}>
            Cancel
          </button>
        </div>
      )}
      {c.status === 'failed' && (
        <div className="mt-1">
          <p>The coach stopped before finishing. Nothing on the table changed.</p>
          <button className="btn mt-3" onClick={() => void coachMe()}>
            Ask again
          </button>
        </div>
      )}
      {c.status === 'ready' && !k && (
        <p className="mt-1">
          No sensible legal shot turned up from here. Play the thinnest safe hit you can, or tie the balls up.
        </p>
      )}
      {k && text && c.step === null && (
        <>
          <h2 className="font-serif text-[19px] leading-snug font-medium">{text.title}</h2>
          {!c.trying && (
            <>
              <p className="mt-2">{text.how}</p>
              <p className="mt-2 text-soft">{text.why}</p>
              <p className="mt-2 text-soft">{text.risk}</p>
            </>
          )}
          {c.trying && (
            <p className="mt-2 text-soft">
              {text.how} The yellow dashes show the line. Set the tip and speed yourself.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-brass" onClick={showMe}>
              Show me
            </button>
            <button className="btn" onClick={() => handOver(true)}>
              Walk me through it
            </button>
            {!c.trying && (
              <button className="btn" onClick={() => handOver(false)}>
                Let me try
              </button>
            )}
          </div>
          {c.advice!.pushOut && !s.game?.decision && (
            <p className="mt-3 border-t border-line pt-3 text-soft">
              Nothing here is good. You may push out instead: roll the cue ball somewhere awkward for both
              players.{' '}
              <button className="text-brass underline underline-offset-2" onClick={togglePushOut}>
                Declare push-out
              </button>
            </p>
          )}
          {c.advice!.shots.length > 1 && (
            <div className="mt-3 border-t border-line pt-2">
              <p className="eyebrow">Other ideas</p>
              {c.advice!.shots.map((o, i) =>
                i === c.pick ? null : (
                  <button
                    key={i}
                    className="flex min-h-10 w-full items-center justify-between gap-3 text-left hover:text-brass"
                    onClick={() => pickShot(i)}
                  >
                    <span>{explain(o, world().p, s.balls).title}</span>
                    <span className="num shrink-0 text-[13px] text-soft">{Math.round(o.chance * 100)}%</span>
                  </button>
                ),
              )}
            </div>
          )}
        </>
      )}
      {k && text && c.step !== null && <Walk />}
    </section>
  );
}

function Walk() {
  const c = useCoach();
  const s = useSession();
  const k = picked(c)!;
  const steps = explain(k, world().p, s.balls).steps;
  const i = Math.min(c.step!, steps.length - 1);
  const step = steps[i]!;
  const done = stepDone(step.key, k, s);
  const last = i === steps.length - 1;
  return (
    <div aria-live="polite">
      <p className="num text-[13px] text-soft">
        Step {i + 1} of {steps.length}
      </p>
      <p className="mt-1 text-[15px]">{step.text}</p>
      {done !== null && (
        <p className={`mt-2 text-[13px] ${done ? 'text-good' : 'text-soft'}`}>
          {done ? 'That is set.' : 'Not there yet.'}{' '}
          {!done && (
            <button className="text-brass underline underline-offset-2" onClick={() => doStep(step.key, k)}>
              Set it for me
            </button>
          )}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          className="btn btn-quiet"
          onClick={() => {
            useCoach.setState({ step: i ? i - 1 : null });
            if (!i) {
              useSession.setState({ idealAim: null });
              setAll(k);
            }
          }}
        >
          Back
        </button>
        {last ? (
          <button className="btn btn-brass" onClick={() => shoot()}>
            Shoot
          </button>
        ) : (
          <button className="btn btn-brass" onClick={() => useCoach.setState({ step: i + 1 })}>
            Next
          </button>
        )}
      </div>
    </div>
  );
}

const Watching = () => (
  <p className="surface px-3 py-2 text-[13px] text-soft">Demonstration. The table goes back afterwards.</p>
);
