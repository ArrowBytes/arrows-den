import { useMemo } from 'react';
import { explain } from '../coach/explain';
import { useAssist } from '../state/assist';
import { closeCoach, coachMe, lineUp, useCoach } from '../state/coach';
import { retry, togglePushOut, useSession } from '../state/session';
import { IconClose } from './icons';

/** One card: what went wrong last time, how to hit this shot, and how to be ready for the next ball. */
export function CoachCard() {
  const c = useCoach();
  const phase = useSession((s) => s.phase);
  const decision = useSession((s) => !!s.game?.decision);
  const can = useSession((s) => s.canUndo);
  const input = useSession((s) => s.input.aim);
  const last = useAssist((s) => s.analysis);
  const k = c.shot;
  const text = useMemo(() => k && explain(k), [k]);
  if (c.status === 'off' || phase !== 'aim') return null;
  const wrong = last && (!last.potted || last.position === 'poor');
  const lined =
    !!k && Math.abs(Math.atan2(Math.sin(input - k.input.aim), Math.cos(input - k.input.aim))) < 0.0004;
  return (
    <section
      aria-label="Coach"
      data-cover="side"
      className="surface scroll pointer-events-auto max-h-[calc(100dvh-13rem)] w-80 max-w-full p-4 text-[14px] short:max-h-[calc(100dvh-6.5rem)] short:w-72 short:p-3 stack:max-h-[34dvh] stack:w-full"
    >
      <div className="flex items-start justify-between">
        <h2 className="font-serif text-[19px] leading-snug font-medium">{text?.title ?? 'Coach'}</h2>
        <button className="-mt-1 -mr-1 p-1 text-soft hover:text-paper" onClick={closeCoach}>
          <IconClose />
          <span className="sr-only">{c.status === 'thinking' ? 'Cancel' : 'Close coach'}</span>
        </button>
      </div>
      {last && (
        <div className="mt-2 border-b border-line pb-3">
          <h3 className="eyebrow">Your last shot</h3>
          <p className={wrong ? 'text-foul' : 'text-good'}>{last.headline}</p>
          {wrong && (
            <p className="mt-1">
              {last.cause} {last.fix}
            </p>
          )}
          {wrong && can && (
            <button
              className="mt-1 min-h-6 text-[13px] text-brass underline underline-offset-2"
              onClick={() => retry(last.ideal)}
            >
              Try that one again
            </button>
          )}
        </div>
      )}
      {c.status === 'thinking' && (
        <div className="mt-3" role="status">
          <p>Looking at the table…</p>
          <div className="mt-2 h-[3px] w-full overflow-hidden rounded bg-white/15">
            <div className="h-full bg-brass" style={{ width: `${Math.round(c.progress * 100)}%` }} />
          </div>
        </div>
      )}
      {c.status === 'failed' && (
        <div className="mt-3">
          <p>The coach stopped before finishing. Nothing on the table changed.</p>
          <button className="btn mt-3" onClick={() => void coachMe()}>
            Ask again
          </button>
        </div>
      )}
      {c.status === 'ready' && !k && (
        <p className="mt-3">
          {c.note ?? 'There is no good legal shot from here. Hit the ball thinly and leave a long distance.'}
        </p>
      )}
      {k && text && (
        <>
          <h3 className="eyebrow mt-3">How to hit it</h3>
          <p>{text.hit}</p>
          <p className="mt-1 text-soft">{text.stroke}</p>
          <h3 className="eyebrow mt-3">For the next ball</h3>
          <p>{text.next}</p>
          {text.risk && <p className="mt-1 text-soft">{text.risk}</p>}
          <button className="btn btn-brass mt-3 w-full" disabled={lined} onClick={lineUp}>
            {lined ? 'Lined up' : 'Line it up for me'}
          </button>
          {c.pushOut && !decision && (
            <p className="mt-3 text-soft">
              Nothing here is good. You may push out instead.{' '}
              <button className="min-h-6 text-brass underline underline-offset-2" onClick={togglePushOut}>
                Declare push-out
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}
