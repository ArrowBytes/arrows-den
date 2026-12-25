import { useRef, type KeyboardEvent, type PointerEvent as RPE } from 'react';
import { IconLock } from './icons';
import { setInput, useSession } from '../state/session';

const PER_PX = 0.01;
const turn = (deg: number): void => {
  const s = useSession.getState();
  setInput({ aim: s.input.aim - (deg * Math.PI) / 180 });
};

/** Touch screens have no Shift key: this strip turns the aim one hundredth of a degree per pixel. */
export function FineAim({ className = '' }: { className?: string }) {
  const x = useRef<number | null>(null);
  const ticks = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const phase = useSession((s) => s.phase);
  const locked = useSession((s) => s.locked);
  if (phase !== 'aim') return null;
  const slide = (d: number): void => {
    turn(d * PER_PX);
    offset.current = (offset.current + d) % 12;
    if (ticks.current) ticks.current.style.backgroundPositionX = `${offset.current}px`;
  };
  const keys = (e: KeyboardEvent): void => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    slide(d);
  };
  const move = (e: RPE): void => {
    if (x.current === null) return;
    slide(e.clientX - x.current);
    x.current = e.clientX;
  };
  return (
    <div className={`surface pointer-events-auto h-12 items-stretch overflow-hidden short:h-11 ${className}`}>
      <button
        className="w-11 shrink-0 text-[18px]"
        disabled={locked}
        onClick={() => slide(-1)}
        aria-label="Turn 0.01 degrees left"
      >
        ‹
      </button>
      <div
        ref={ticks}
        role="application"
        tabIndex={0}
        aria-label="Fine aim. Drag sideways, or use the left and right arrow keys, 0.01 degrees a step."
        className={`fine-strip relative flex-1 touch-none ${locked ? 'opacity-40' : ''}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          x.current = e.clientX;
        }}
        onPointerMove={move}
        onPointerUp={() => (x.current = null)}
        onPointerCancel={() => (x.current = null)}
        onKeyDown={keys}
      >
        <span className="pointer-events-none absolute inset-x-0 top-1 text-center text-[12px] text-paper">
          Fine aim
        </span>
      </div>
      <button
        className="w-11 shrink-0 text-[18px]"
        disabled={locked}
        onClick={() => slide(1)}
        aria-label="Turn 0.01 degrees right"
      >
        ›
      </button>
      <button
        className={`w-12 shrink-0 border-l border-line ${locked ? 'on' : 'text-soft'} grid place-items-center`}
        aria-pressed={locked}
        onClick={() => useSession.setState({ locked: !locked })}
      >
        <IconLock open={!locked} />
        <span className="sr-only">Lock aim</span>
      </button>
    </div>
  );
}
