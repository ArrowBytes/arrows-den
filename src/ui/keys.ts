import { useEffect } from 'react';
import {
  cueBall,
  endReplay,
  moveBall,
  newRack,
  retry,
  setCamera,
  setInput,
  setPanel,
  shoot,
  startReplay,
  undo,
  useSession,
} from '../state/session';
import { next, useTraining } from '../state/training';
import { live } from '../state/live';
import { sound } from '../scene/sound';
import { CAMERA_ORDER } from './Hud';

export const SHORTCUTS: [string, string][] = [
  ['Left / Right', 'Turn the aim 0.25°'],
  ['Shift + Left / Right', 'Turn the aim 0.01°'],
  ['Up / Down', 'Shot speed'],
  ['W A S D', 'Tip position'],
  ['X', 'Centre the tip'],
  ['E / Q', 'Raise or lower the cue'],
  ['L', 'Lock the aim'],
  ['Space', 'Shoot, or skip to the end'],
  ['B', 'Move the cue ball with the arrows; B again to finish'],
  ['1 to 5', 'Cameras: cue, standing, orbit, overhead, follow'],
  ['C', 'Coach me'],
  ['I', 'Pool guide'],
  ['U / R', 'Undo, or retry the last shot'],
  ['P', 'Replay the last shot'],
  ['N', 'New rack'],
  ['?', 'This list'],
  ['Esc', 'Close a panel'],
];

let placingKeys = false;

export function useKeys(onCoach: () => void): void {
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      const el = e.target instanceof HTMLElement ? e.target : document.body;
      const typing = el.matches('input[type=text], textarea, select');
      const s = useSession.getState();
      if (e.key === 'Escape') {
        if (s.phase === 'replay') endReplay();
        useSession.setState({ panel: 'none', locked: false });
        placingKeys = false;
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el.matches('input[type=range]') && e.key.startsWith('Arrow')) return;
      if (el.matches('button, summary, a') && (e.key === ' ' || e.key === 'Enter')) return;
      sound.unlock();
      const i = s.input;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [0, 1],
        ArrowRight: [0, -1],
        ArrowUp: [1, 0],
        ArrowDown: [-1, 0],
      };
      if (placingKeys && arrows[k]) {
        const c = cueBall(s.balls);
        const d = e.shiftKey ? 0.001 : 0.012;
        if (c) moveBall(0, c.x + arrows[k]![0] * d, c.y + arrows[k]![1] * d);
        e.preventDefault();
        return;
      }
      const aim = ((e.shiftKey ? 0.01 : 0.25) * Math.PI) / 180;
      const actions: Record<string, () => void> = {
        ArrowLeft: () => setInput({ aim: i.aim + aim }),
        ArrowRight: () => setInput({ aim: i.aim - aim }),
        ArrowUp: () => setInput({ speed: i.speed * 1.04 + 0.01 }),
        ArrowDown: () => setInput({ speed: i.speed / 1.04 - 0.01 }),
        w: () => setInput({ b: i.b + 0.05 }),
        s: () => setInput({ b: i.b - 0.05 }),
        a: () => setInput({ a: i.a - 0.05 }),
        d: () => setInput({ a: i.a + 0.05 }),
        x: () => setInput({ a: 0, b: 0 }),
        e: () => setInput({ elevation: Math.max(i.elevation, s.elevation.min) + 0.0175 }),
        q: () => setInput({ elevation: i.elevation - 0.0175 }),
        l: () => useSession.setState({ locked: !s.locked }),
        ' ': () =>
          s.phase === 'aim'
            ? s.training && s.hold && useTraining.getState().verdict
              ? next()
              : void shoot()
            : void (live.skip = true),
        b: () => {
          placingKeys = !placingKeys && (s.placing || (s.mode === 'practice' && !s.training));
        },
        c: () => !s.training && onCoach(),
        u: undo,
        r: () => retry(),
        p: () => startReplay(),
        n: () => s.phase === 'aim' && !s.training && newRack(),
        i: () => setPanel('info'),
        '?': () => setPanel('shortcuts'),
      };
      if (/^[1-5]$/.test(k)) setCamera(CAMERA_ORDER[+k - 1]!);
      else if (actions[k]) actions[k]!();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [onCoach]);
}
