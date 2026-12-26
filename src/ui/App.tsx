import { useCallback, useEffect, useRef, useState } from 'react';
import { PoolScene } from '../scene/PoolScene';
import { sound } from '../scene/sound';
import { decodeLayout, encodeLayout } from '../state/layouts';
import { refreshAssist, startAssist, useAssist } from '../state/assist';
import * as actions from '../state/session';
import { newRack, setLayout, useSession } from '../state/session';
import { coachMe, startCoach, useCoach } from '../state/coach';
import { startProgress, useProgress } from '../state/progress';
import { startTraining, useTraining } from '../state/training';
import { CoachCard } from './Coach';
import { DrillsPanel, InfoPanel, ProgressPanel, TrainingCard } from './Learn';
import { DiamondCard, PathCard } from './Assist';
import { useSettings, world } from '../state/settings';
import { Hint, Messages, Readout, Status, Toolbar, TopBar } from './Hud';
import { FineAim } from './FineAim';
import { Update } from './Update';
import { useKeys } from './keys';
import { LayoutsPanel, SettingsPanel, ShortcutsPanel } from './Panels';
import { ShotConsole } from './ShotConsole';

function openShared(): boolean {
  const m = /^#t=([0-9a-z]+)$/.exec(location.hash);
  const balls = m && decodeLayout(m[1]!, world().table);
  if (!balls?.some((b) => b.id === 0)) return false;
  setLayout(balls);
  return true;
}

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const [fail, setFail] = useState<'none' | 'webgl' | 'lost'>('none');
  const panel = useSession((s) => s.panel);
  const learning = useTraining((s) => s.kind !== null);
  const coaching = useCoach((s) => s.status !== 'off') || learning;
  const coach = useCallback(() => void coachMe(), []);
  useKeys(coach);
  useEffect(() => {
    if (!useSession.getState().balls.length && !openShared()) newRack('nine');
    const onHash = (): void => void openShared();
    window.addEventListener('hashchange', onHash);
    let scene: PoolScene | null = null;
    const offs: (() => void)[] = [];
    try {
      scene = new PoolScene(host.current!, (lost) => setFail(lost ? 'lost' : 'none'));
      const sc = scene;
      sc.onPreview = refreshAssist;
      offs.push(
        startAssist(),
        startCoach(),
        startProgress(),
        startTraining(),
        useTraining.subscribe((c, o) => {
          if (c.zones !== o.zones) sc.setZones(c.zones);
        }),
        useCoach.subscribe((c, o) => {
          if (c.zones !== o.zones) sc.setZones(c.zones);
        }),
        useAssist.subscribe((a, o) => {
          if (a.landing === o.landing && a.system === o.system && a.reveal === o.reveal) return;
          sc.extras = {
            landing: a.landing,
            diamonds: a.system ? [{ points: a.system.points, label: a.system.label }] : [],
            reveal: a.reveal,
          };
          sc.redraw();
        }),
      );
      if (import.meta.env.DEV || location.search.includes('test'))
        (window as unknown as Record<string, unknown>).__llb = {
          scene,
          session: useSession,
          actions,
          link: () =>
            `${location.origin}/?test#t=${encodeLayout(useSession.getState().balls, world().table)}`,
          settings: useSettings,
          assist: useAssist,
          coach: useCoach,
          training: useTraining,
          progress: useProgress,
        };
    } catch (e) {
      console.error(e);
      setFail('webgl');
    }
    let byPointer = false;
    const unlock = (): void => {
      byPointer = true;
      sound.unlock();
    };
    const typed = (): void => {
      byPointer = false;
    };
    window.addEventListener('keydown', typed, true);
    window.addEventListener('pointerdown', unlock);
    // After a mouse or touch press, give the keys back to the table; otherwise Space would press the same
    // button again instead of shooting. Keyboard presses (detail 0) keep their focus.
    const release = (e: MouseEvent): void => {
      const el = e.target instanceof Element && e.target.closest<HTMLElement>('button, input[type=range]');
      if (e.detail > 0 && el) el.blur();
    };
    const picked = (e: Event): void => {
      if (byPointer && e.target instanceof HTMLSelectElement) e.target.blur();
    };
    window.addEventListener('click', release);
    window.addEventListener('change', picked);
    return () => {
      for (const f of offs) f();
      scene?.dispose();
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', typed, true);
      window.removeEventListener('click', release);
      window.removeEventListener('change', picked);
    };
  }, []);
  return (
    <main className="h-full w-full">
      <div ref={host} className="absolute inset-0" />
      {/* Covers the table, so it must let presses through; each control turns them back on for itself. */}
      <div className="pointer-events-none relative h-full w-full">
        {fail !== 'none' && (
          <div className="pointer-events-auto absolute inset-0 z-40 grid place-items-center bg-ink/95 p-6 text-center">
            <div className="max-w-md">
              <h2 className="font-serif text-2xl">
                {fail === 'lost' ? 'The graphics stopped for a moment' : 'This browser cannot draw the table'}
              </h2>
              <p className="mt-3 text-soft">
                {fail === 'lost'
                  ? 'Your device reclaimed the graphics memory. The table normally returns by itself; if it does not, reload the page. Your settings and progress are safe.'
                  : 'Arrows Den needs WebGL2. Update your browser, or turn on hardware acceleration in its settings, then reload.'}
              </p>
              <button className="btn btn-brass mt-5" onClick={() => location.reload()}>
                Reload
              </button>
            </div>
          </div>
        )}
        <TopBar onCoach={learning ? undefined : coach} />
        <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex flex-col items-center gap-2 px-3 short:top-2 short:z-20">
          <div className={`wide:hidden ${coaching ? 'hidden' : 'recede'}`}>
            <Status />
          </div>
          <Messages />
          {!coaching && (
            <div className="recede">
              <Hint />
            </div>
          )}
          {!coaching && (
            <div className="wide:hidden">
              <Readout />
            </div>
          )}
          <div className="w-full wide:hidden">{learning ? <TrainingCard /> : <CoachCard />}</div>
        </div>
        <div className="pointer-events-none absolute top-16 left-3 z-10 flex flex-col gap-2 stack:hidden short:top-12 short:left-2">
          <div className={`self-start ${coaching ? 'short:hidden' : 'recede'}`}>
            <Status />
          </div>
          {learning ? <TrainingCard /> : <CoachCard />}
          <DiamondCard />
        </div>
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end gap-2 p-3 wide:flex-row wide:items-end wide:justify-between short:p-2">
          <div className="flex flex-wrap items-end gap-2 self-end stack:order-1 stack:w-full stack:justify-between wide:self-end">
            <div className="flex flex-col gap-2 stack:w-full">
              <FineAim className="hidden touch:short:flex" />
              <Toolbar />
            </div>
            <div className={`stack:hidden ${coaching ? 'short:hidden' : ''}`}>
              <Readout />
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 self-end stack:order-2 stack:w-full stack:items-stretch short:flex-row short:items-end">
            <PathCard />
            <FineAim className="hidden touch:tall:flex" />
            <ShotConsole />
          </div>
        </div>
        {panel === 'info' && <InfoPanel />}
        {panel === 'drills' && <DrillsPanel />}
        {panel === 'progress' && <ProgressPanel />}
        {panel === 'settings' && <SettingsPanel />}
        {panel === 'layouts' && <LayoutsPanel />}
        {panel === 'shortcuts' && <ShortcutsPanel />}
        <Update />
      </div>
    </main>
  );
}
